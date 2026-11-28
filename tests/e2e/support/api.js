// Tiện ích dùng chung cho kịch bản E2E và đo NFR-05: đăng nhập trên giao diện, thao tác đơn qua API.
import { expect } from "@playwright/test";

export const PASSWORD = "demo12345";
export const RESTAURANT_1 = { lat: 10.7705, lng: 106.6932 };   // Hokkaido Sachi
export const DELIVERY_POINT = { lat: 10.7822, lng: 106.6932 }; // cách nhà hàng 1 khoảng 1,3 km

export async function loginPage(browser, email, options = {}) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto("/login.html");
    await page.fill("#email", email);
    await page.fill("#password", PASSWORD);
    await page.click("#submit-button");
    await expect(page).not.toHaveURL(/login\.html/);
    return { context, page };
}

// Phiên API của một tài khoản; call() trả phần data và báo lỗi kèm mã HTTP nếu yêu cầu thất bại.
export async function session(request, email) {
    const login = await request.post("/api/auth/login", { data: { email, password: PASSWORD } });
    expect(login.ok()).toBeTruthy();
    const headers = { Authorization: `Bearer ${(await login.json()).data.token}` };
    const call = async (method, path, data) => {
        const response = await request.fetch("/api" + path, { method, headers, data });
        const json = await response.json();
        if (!response.ok()) throw new Error(`${method} ${path} → ${response.status()} ${json.error ?? ""}`);
        return json.data;
    };
    return { headers, call };
}

export async function placeOrder(customer, tag) {
    const items = [{ menuItemId: 1, quantity: 1, selectedOptionIds: [] }];
    const quote = await customer.call("POST", "/cart/quote", { restaurantId: 1, items, deliveryLocation: DELIVERY_POINT });
    return (await customer.call("POST", "/orders", {
        restaurantId: 1, items, deliveryLocation: DELIVERY_POINT, deliveryAddress: "18 Lê Văn Sỹ, Quận 3",
        paymentMethod: "COD", requestKey: `${tag}-${Date.now()}-${Math.random()}`, quoteFingerprint: quote.quoteFingerprint,
    })).order;
}

export const transition = async (actor, order, targetStatus, extra = {}) =>
    (await actor.call("POST", `/orders/${order.id}/transitions`, { targetStatus, expectedVersion: order.version, ...extra })).order;

// Tài xế trực tuyến tại nhà hàng 1 rồi nhận lời mời của đúng đơn này.
export async function acceptOffer(driver, order) {
    await driver.call("PUT", "/driver/status", { status: "AVAILABLE", location: RESTAURANT_1 });
    await expect.poll(async () => (await driver.call("GET", "/driver/board")).offer?.id ?? null, { timeout: 40_000 }).toBe(order.id);
    const { offer } = await driver.call("GET", "/driver/board");
    return await driver.call("POST", `/driver/offers/${offer.offerId}/accept`).then(d => d.order);
}
