// TC-12 (FR-17): bản đồ theo dõi tài xế ở trang "Đơn của tôi".
// Dịch vụ tìm đường OSRM được giả lập (hoặc chặn) ngay trong trình duyệt nên kết quả không phụ thuộc mạng ngoài.
import { test, expect } from "@playwright/test";
import { loginPage, session, placeOrder, transition, acceptOffer, RESTAURANT_1 } from "./support/api.js";

const OSRM = "**/router.project-osrm.org/**";
// Đường đi giả: 2,4 km, 6 phút, đi qua một điểm lệch khỏi đường thẳng.
const osrmReply = route => {
    const [from, to] = new URL(route.request().url()).pathname.split("/driving/")[1].split(";").map(pair => pair.split(",").map(Number));
    return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ code: "Ok", routes: [{ distance: 2400, duration: 360, geometry: { type: "LineString", coordinates: [from, [from[0] + 0.004, (from[1] + to[1]) / 2], to] } }] }),
    });
};

async function orderOnRoad(request) {
    const customer = await session(request, "khach@gomeal.vn");
    const manager = await session(request, "nhahang@gomeal.vn");
    const driver = await session(request, "taixe@gomeal.vn");
    let order = await placeOrder(customer, "e2e-map");
    for (const status of ["CONFIRMED", "PREPARING", "READY_FOR_PICKUP"]) order = await transition(manager, order, status);
    return { customer, manager, driver, order };
}
const finish = async (driver, order) => {
    for (const status of ["PICKED_UP", "DELIVERING"]) order = await transition(driver, order, status);
    return await transition(driver, order, "DELIVERED", { codCollected: true });
};

test("khách thấy tài xế trên bản đồ từ lúc nhận đơn đến khi giao xong; đường đi theo đường phố", async ({ browser, request }) => {
    const { customer, driver, order } = await orderOnRoad(request);
    const { context, page } = await loginPage(browser, "khach@gomeal.vn");
    await context.route(OSRM, osrmReply);
    await page.goto(`/orders.html?id=${order.id}`);

    // Chưa có tài xế: API không trả vị trí, bản đồ chỉ có nhà hàng và điểm giao.
    expect((await customer.call("GET", `/orders/${order.id}`)).order.driverLocation).toBeNull();
    await expect(page.locator(".track-info")).toContainText("Đang tìm tài xế");
    await expect(page.locator(".track-map .map-pin")).toHaveCount(2);

    // Tài xế nhận đơn: xuất hiện ghim thứ ba và dòng quãng đường còn lại theo đường phố.
    let current = await acceptOffer(driver, order);
    const located = (await customer.call("GET", `/orders/${order.id}`)).order.driverLocation;
    expect(located.lat).toBeCloseTo(RESTAURANT_1.lat, 3);
    await expect(page.locator(".track-map .map-pin")).toHaveCount(3, { timeout: 10_000 });
    await expect(page.locator(".track-info")).toContainText("đang đến nhà hàng");
    await expect(page.locator(".track-info")).toContainText("2,4 km · khoảng 6 phút");
    await expect(page.locator(".track-info")).not.toContainText("ước tính");

    // Tài xế di chuyển: vị trí mới tới màn hình khách trong một chu kỳ tải lại.
    await driver.call("PUT", "/driver/location", { lat: 10.7760, lng: 106.6932 });
    current = await transition(driver, current, "PICKED_UP");
    await expect(page.locator(".track-info")).toContainText("đang đến chỗ bạn", { timeout: 10_000 });

    // Giao xong: bản đồ ẩn, API không còn trả vị trí tài xế.
    current = await transition(driver, current, "DELIVERING");
    await transition(driver, current, "DELIVERED", { codCollected: true });
    await expect(page.locator(`.order-item[data-id="${order.id}"]`)).toContainText("Hoàn thành", { timeout: 10_000 });
    await expect(page.locator("#detail .track-map")).toHaveCount(0);
    expect((await customer.call("GET", `/orders/${order.id}`)).order.driverLocation).toBeNull();
    await context.close();
});

test("không gọi được dịch vụ tìm đường thì vẽ đường thẳng và ghi rõ là ước tính", async ({ browser, request }) => {
    const { driver, order } = await orderOnRoad(request);
    // Tài xế đã lấy món, đang ở nhà hàng: còn cách điểm giao khoảng 1,3 km theo đường thẳng.
    let current = await transition(driver, await acceptOffer(driver, order), "PICKED_UP");
    const { context, page } = await loginPage(browser, "khach@gomeal.vn");
    await context.route(OSRM, route => route.abort());
    await context.route("**/routes.googleapis.com/**", route => route.abort());
    try {
        await page.goto(`/orders.html?id=${order.id}`);
        await expect(page.locator(".track-map .map-pin")).toHaveCount(3, { timeout: 10_000 });
        await expect(page.locator(".track-info")).toContainText("1,3 km", { timeout: 15_000 });
        await expect(page.locator(".track-info")).toContainText("ước tính đường thẳng");
    } finally {
        current = await transition(driver, current, "DELIVERING");
        await transition(driver, current, "DELIVERED", { codCollected: true });
        await context.close();
    }
});

test("tài xế đang giao gửi vị trí 5 giây một lần", async ({ browser, request }) => {
    const { driver, order } = await orderOnRoad(request);
    const accepted = await acceptOffer(driver, order);
    const { context, page } = await loginPage(browser, "taixe@gomeal.vn", { permissions: ["geolocation"], geolocation: { latitude: RESTAURANT_1.lat, longitude: RESTAURANT_1.lng } });
    await context.route(OSRM, osrmReply);
    const sent = [];
    page.on("request", req => { if (req.method() === "PUT" && req.url().endsWith("/api/driver/location")) sent.push(Date.now()); });
    try {
        await page.reload();
        await expect.poll(() => sent.length, { timeout: 25_000 }).toBeGreaterThanOrEqual(3);
        const gaps = sent.slice(1).map((at, i) => at - sent[i]);
        expect(Math.max(...gaps)).toBeLessThanOrEqual(6_500); // chu kỳ 5 giây, cho phép trễ mạng
    } finally {
        await finish(driver, accepted);
        await context.close();
    }
});
