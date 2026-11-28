// FR-08 (tùy chọn của món), hồ sơ nhà hàng và FR-02 (tìm theo tên món).
// Dùng nhà hàng 5 (Trà Sữa Mây) để không ảnh hưởng các kịch bản khác đang dùng nhà hàng 1.
import { test, expect } from "@playwright/test";
import { loginPage } from "./support/api.js";

test("quản lý thêm, sửa, tạm ngừng tùy chọn của món; trang khách hiện đúng", async ({ browser }) => {
    const { context, page } = await loginPage(browser, "nhahang5@gomeal.vn");
    await expect(page).toHaveURL(/restaurant-management\.html/);
    const name = `Tùy chọn E2E ${Date.now()}`;

    const firstRow = page.locator("#menu-items tr").first();
    const itemId = await firstRow.locator("[data-options]").getAttribute("data-options");
    await firstRow.locator("[data-options]").click();
    await expect(page.locator("#option-dialog")).toBeVisible();

    await page.fill("#option-name", name);
    await page.fill("#option-surcharge", "7000");
    await page.click("#option-submit");
    const row = page.locator("#option-list [data-option-row]").filter({ has: page.locator(`input[name="name"][value="${name}"]`) });
    await expect(row).toBeVisible();
    await expect(firstRow).toContainText(name); // bảng thực đơn phía sau cũng cập nhật

    // Sửa phụ thu rồi lưu.
    await row.locator('input[name="surcharge"]').fill("9000");
    await row.locator('button[type="submit"]').click();
    await expect(firstRow).toContainText("9.000");

    // Phụ thu âm bị backend từ chối, hộp thoại hiện lỗi.
    await page.fill("#option-name", "Phụ thu âm");
    await page.locator("#option-surcharge").evaluate(el => { el.removeAttribute("min"); el.value = "-1000"; });
    await page.click("#option-submit");
    await expect(page.locator("#option-error")).not.toBeEmpty();

    // Khách thấy tùy chọn mới khi bấm thêm món.
    const guest = await (await browser.newContext()).newPage();
    await guest.goto("/hokkaidosachi.html?r=5");
    await guest.click(`[data-a="${itemId}"]`);
    await expect(guest.locator("#optF")).toContainText(name);
    await expect(guest.locator("#optF")).toContainText("9.000");

    // Tạm ngừng tùy chọn: khách không còn chọn được.
    await row.locator("[data-option-toggle]").click();
    await expect(row).toContainText("Tạm hết");
    const menu = (await (await guest.request.get("/api/restaurants/5/menu")).json()).data;
    const saved = menu.items.find(i => i.id === Number(itemId)).options.find(o => o.name === name);
    expect(saved).toMatchObject({ surcharge: 9000, available: false });

    await guest.context().close();
    await context.close();
});

test("quản lý sửa hồ sơ nhà hàng; khách thấy tên mới và tìm được theo tên món", async ({ browser }) => {
    const { context, page } = await loginPage(browser, "nhahang5@gomeal.vn");
    const name = `Trà Sữa Mây ${Date.now() % 100000}`;
    await expect(page.locator("#rest-name")).not.toHaveValue("");
    const original = await page.inputValue("#rest-name");

    await page.fill("#rest-phone", "123");
    await page.click("#settings-submit");
    expect(await page.locator("#rest-phone").evaluate(el => el.validity.valid)).toBe(false); // trình duyệt chặn số sai định dạng

    await page.fill("#rest-name", name);
    await page.fill("#rest-phone", "0283822055");
    await page.click("#settings-submit");
    await expect(page.locator("h1 [data-restaurant-name]")).toHaveText(name);

    const guest = await (await browser.newContext()).newPage();
    await guest.goto("/index.html");
    await expect(guest.locator(".restaurant-card", { hasText: name })).toBeVisible();

    // Tìm theo tên món: "Phở bò" không nằm trong tên nhà hàng nào, chỉ nhà hàng bán món đó hiện ra.
    await guest.fill("#restaurant-search", "Phở bò");
    await expect(guest.locator(".restaurant-card")).toHaveCount(1);
    await expect(guest.locator(".restaurant-card")).toContainText("Phở Bắc Hà Nội");
    await guest.fill("#restaurant-search", "món không tồn tại");
    await expect(guest.locator("#restaurant-empty")).toBeVisible();

    // Trả lại tên cũ để các lần chạy sau thấy dữ liệu mẫu ban đầu.
    await page.fill("#rest-name", original);
    await page.click("#settings-submit");
    await expect(page.locator("h1 [data-restaurant-name]")).toHaveText(original);
    await guest.context().close();
    await context.close();
});
