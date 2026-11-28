/* global document */
// Đo NFR-05: độ trễ hiển thị trạng thái đơn trên màn hình "Đơn của tôi" trong điều kiện tải NFR-01.
//
// Cách đo:
//   1. Chạy backend trên MySQL với bộ dữ liệu tải (100 nhà hàng, 2.000 món, 10.000 đơn) và phục vụ luôn giao diện.
//   2. Chạy 100 người dùng ảo theo kịch bản NFR-01 (nfr/load-client.mjs) ở một tiến trình riêng, suốt thời gian đo.
//   3. Mở trang orders.html bằng Chromium, lần lượt đổi trạng thái đơn qua API. Mỗi lần đổi, tính thời gian từ lúc
//      API trả về (giao dịch đã commit) đến lúc nhãn trạng thái trên màn hình đổi theo. Trước mỗi lần đổi nghỉ ngẫu
//      nhiên 0–4 giây để thời điểm đổi rơi đều trong chu kỳ tải lại 4 giây của trang.
//   4. Ghi kết quả vào tests/results/NFR-05-results.json rồi xóa các đơn đã tạo khỏi bộ dữ liệu tải.
//
// Chạy: npm run nfr05   (cần MySQL đang chạy; mất khoảng 20 phút với 105 lần đo)
// Chạy thử nhanh: SAMPLES=14 WARMUP_SECONDS=10 npm run nfr05 (không tính là kết quả chính thức)
import { fork } from "node:child_process";
import { once } from "node:events";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { mkdirSync, writeFileSync } from "node:fs";
import { cpus, totalmem, platform, release } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { MysqlStore } from "../../database/src/mysql-store.js";
import { seedLoad } from "../../database/scripts/database.js";
import { createSystem, createApp } from "../../backend/src/app.js";

const WARMUP = Number(process.env.WARMUP_SECONDS ?? 120); // làm nóng như NFR-01
const TARGET = Number(process.env.SAMPLES ?? 105);        // số lần đổi trạng thái cần đo (bội của 7: mỗi đơn 7 lần)
const LIMIT_MS = 5000;
const path = relative => fileURLToPath(new URL(relative, import.meta.url));
const RESULT = path("../results/NFR-05-results.json");
const LABEL = { CONFIRMED: "Đã xác nhận", PREPARING: "Đang chuẩn bị", READY_FOR_PICKUP: "Chờ tài xế", DRIVER_ASSIGNED: "Đã có tài xế", PICKED_UP: "Đã lấy món", DELIVERING: "Đang giao", DELIVERED: "Hoàn thành" };
const RESTAURANT = { lat: 10.7705, lng: 106.6932 };
const DELIVERY = { lat: 10.7822, lng: 106.6932 };

const store = await MysqlStore.open({ database: process.env.LOAD_DB_NAME ?? "gomeal_m3_load" });
if (!await store.find("users", {})) await seedLoad(store);
const count = async table => (await store.query(`SELECT count(*) AS n FROM ${table}`))[0].n;
if (await count("orders") !== 10000) throw new Error("Bộ dữ liệu tải phải có đúng 10.000 đơn trước khi đo.");
const [{ lastOrder }] = await store.query("SELECT max(id) AS lastOrder FROM orders");
const [{ lastNotification }] = await store.query("SELECT coalesce(max(id),0) AS lastNotification FROM notifications");
const driverBefore = await store.find("drivers", { id: 1 });

const system = createSystem({ store, logger: () => {} });
const server = createApp(system, { uiDir: path("../../frontend/") }).listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
const worker = setInterval(system.tick, 30000);

async function session(email) {
    const { token } = await system.auth.login({ email, password: "demo12345" });
    return async (method, route, body) => {
        const response = await fetch(`${origin}/api${route}`, { method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
        const json = await response.json();
        if (!response.ok) throw new Error(`${method} ${route} → ${response.status} ${json.error ?? ""}`);
        return json.data;
    };
}

// 100 người dùng ảo chạy ở tiến trình riêng, cùng kịch bản với lần đo NFR-01, cho tới khi đo xong.
const clients = await Promise.all(Array.from({ length: 100 }, async (_, i) => ({ token: (await system.auth.login({ email: `load${1000 + i}@gomeal.vn`, password: "demo12345" })).token, orderId: i + 1 })));
const load = fork(path("./load-client.mjs"), [], { stdio: ["ignore", "inherit", "inherit", "ipc"] });
const loadStats = once(load, "message").then(([stats]) => stats);
load.send({ base: `${origin}/api`, clients, warmupSeconds: WARMUP });
console.log(`Tải theo kịch bản NFR-01: 100 người dùng ảo, làm nóng ${WARMUP} giây, chạy tới khi đo đủ ${TARGET} lần đổi trạng thái.`);

const samples = [];
let browser, browserVersion, loadResult;
try {
    const customer = await session("khach@gomeal.vn");
    const manager = await session("nhahang@gomeal.vn");
    const driver = await session("taixe@gomeal.vn");
    browser = await chromium.launch();
    browserVersion = browser.version();
    const page = await browser.newPage();
    await page.goto(`${origin}/login.html`);
    await page.fill("#email", "khach@gomeal.vn");
    await page.fill("#password", "demo12345");
    await page.click("#submit-button");
    await page.waitForURL(url => !url.href.includes("login.html"));
    const shown = label => page.waitForFunction(text => document.querySelector("#detail .panel-heading .pill")?.textContent === text, label, { polling: 25, timeout: 30000 });

    // Đổi trạng thái (act), rồi đo từ lúc API trả về đến lúc màn hình hiện nhãn mới.
    const measure = async (orderId, status, act) => {
        await sleep(Math.random() * 4000);
        const result = await act();
        const committed = performance.now();
        await shown(LABEL[status]);
        const latencyMs = performance.now() - committed;
        samples.push({ orderId, status, latencyMs: Math.round(latencyMs) });
        return result;
    };

    await sleep(WARMUP * 1000);
    const items = [{ menuItemId: 1, quantity: 1, selectedOptionIds: [] }];
    while (samples.length < TARGET) {
        const quote = await customer("POST", "/cart/quote", { restaurantId: 1, items, deliveryLocation: DELIVERY });
        let { order } = await customer("POST", "/orders", { restaurantId: 1, items, deliveryLocation: DELIVERY, deliveryAddress: "18 Lê Văn Sỹ, Quận 3", paymentMethod: "COD", requestKey: `nfr05-${Date.now()}-${Math.random()}`, quoteFingerprint: quote.quoteFingerprint });
        await page.goto(`${origin}/orders.html?id=${order.id}`);
        await shown("Chờ xác nhận");
        await driver("PUT", "/driver/status", { status: "AVAILABLE", location: RESTAURANT });
        const step = (actor, status, extra) => measure(order.id, status, async () => (await actor("POST", `/orders/${order.id}/transitions`, { targetStatus: status, expectedVersion: order.version, ...extra })).order);
        for (const status of ["CONFIRMED", "PREPARING", "READY_FOR_PICKUP"]) order = await step(manager, status);
        order = await measure(order.id, "DRIVER_ASSIGNED", async () => {
            let offer;
            for (let i = 0; i < 80 && !offer; i++) { offer = (await driver("GET", "/driver/board")).offer; if (!offer) await sleep(500); }
            if (!offer || offer.id !== order.id) throw new Error("Tài xế không nhận được lời mời của đơn đang đo.");
            return (await driver("POST", `/driver/offers/${offer.offerId}/accept`)).order;
        });
        for (const status of ["PICKED_UP", "DELIVERING"]) order = await step(driver, status);
        order = await step(driver, "DELIVERED", { codCollected: true });
        console.log(`Đơn ${order.id}: đã đo ${samples.length} lần đổi trạng thái.`);
    }
} finally {
    await browser?.close();
    load.send("stop");
    loadResult = await loadStats;
    // Trả bộ dữ liệu tải về đúng 10.000 đơn để lần đo NFR-01 sau không bị lệch.
    const referencing = await store.query("SELECT table_name AS name FROM information_schema.columns WHERE table_schema=DATABASE() AND column_name='order_id' AND table_name<>'orders'");
    await store.query("DELETE FROM notifications WHERE id>?", [lastNotification]);
    for (const { name } of referencing) await store.query(`DELETE FROM \`${name}\` WHERE order_id>?`, [lastOrder]);
    await store.query("DELETE FROM orders WHERE id>?", [lastOrder]);
    await store.update("drivers", { id: 1 }, { status: driverBefore.status, lat: driverBefore.lat, lng: driverBefore.lng, location_at: driverBefore.location_at });
    clearInterval(worker);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
}
const ordersAfter = await count("orders");
const [mysql] = await store.query("SELECT VERSION() AS version");
await store.close();

const percentile = (sorted, p) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] ?? null;
const summary = list => {
    const sorted = list.map(s => s.latencyMs).sort((a, b) => a - b);
    return { samples: sorted.length, minMs: sorted[0] ?? null, p50Ms: percentile(sorted, 0.5), p95Ms: percentile(sorted, 0.95), maxMs: sorted.at(-1) ?? null, overLimit: sorted.filter(ms => ms > LIMIT_MS).length };
};
const total = summary(samples);
const result = {
    date: new Date().toISOString(),
    node: process.version,
    machine: { os: `${platform()} ${release()}`, cpu: cpus()[0].model, logicalCpus: cpus().length, ramGB: totalmem() / 2 ** 30 },
    browser: `Chromium ${browserVersion} (Playwright, headless)`,
    mysql: mysql.version,
    database: store.config.database,
    method: "Mở orders.html; đổi trạng thái qua API; đo từ lúc API trả về (đã commit) đến lúc nhãn trạng thái trên màn hình đổi; nghỉ ngẫu nhiên 0–4 giây trước mỗi lần đổi. Trang tải lại 4 giây/lần.",
    load: { scenario: "NFR-01: tìm nhà hàng → xem thực đơn → xem đơn, nghỉ 1 giây giữa hai yêu cầu", warmupSeconds: WARMUP, ...loadResult },
    officialScenario: WARMUP >= 120 && total.samples >= 100,
    limitMs: LIMIT_MS,
    ...total,
    byStatus: Object.fromEntries(Object.keys(LABEL).map(status => [status, summary(samples.filter(s => s.status === status))])),
    datasetRestored: ordersAfter === 10000,
    pass: total.samples >= 100 && total.p95Ms <= LIMIT_MS,
    latenciesMs: samples.map(s => s.latencyMs),
};
mkdirSync(path("../results/"), { recursive: true });
writeFileSync(RESULT, JSON.stringify(result, null, 2) + "\n");
const { latenciesMs, ...printed } = result;
console.log(JSON.stringify(printed, null, 2));
process.exitCode = result.pass ? 0 : 1;
