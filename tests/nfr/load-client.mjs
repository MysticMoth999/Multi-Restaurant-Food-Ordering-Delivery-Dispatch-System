// Tải nền cho phép đo NFR-05: cùng kịch bản với NFR-01 (database/scripts/benchmark-client.js) —
// 100 người dùng ảo lặp tìm nhà hàng → xem thực đơn → xem đơn, nghỉ 1 giây giữa hai yêu cầu.
// Khác ở chỗ chạy tới khi tiến trình cha gửi "stop" rồi mới trả số liệu, để tải phủ hết thời gian đo.
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";

let stopped = false;
process.once("message", async ({ base, clients, warmupSeconds }) => {
    const measureStart = performance.now() + warmupSeconds * 1000;
    const stats = Object.fromEntries(["restaurants", "menu", "order"].map(key => [key, { times: [], errors: 0 }]));
    process.on("message", message => { if (message === "stop") stopped = true; });
    await Promise.all(clients.map(async (client, i) => {
        // Mỗi người dùng ảo tìm quanh một ô khác nhau của lưới nhà hàng tải.
        const lat = (10.7705 + ((i % 10) - 5) * 0.03).toFixed(4), lng = (106.6932 + (Math.floor(i / 10) - 5) * 0.03).toFixed(4);
        const routes = [["restaurants", `/restaurants?lat=${lat}&lng=${lng}`], ["menu", `/restaurants/${i + 1}/menu`], ["order", `/orders/${client.orderId}`]];
        let n = 0;
        while (!stopped) {
            const [key, route] = routes[n++ % routes.length];
            const before = performance.now(), measured = before >= measureStart;
            let failed;
            try {
                const response = await fetch(base + route, { headers: { Authorization: `Bearer ${client.token}` }, signal: AbortSignal.timeout(10000) });
                const body = await response.json();
                failed = !response.ok || !body.data;
            } catch { failed = true; }
            if (measured) { stats[key].times.push(performance.now() - before); if (failed) stats[key].errors++; }
            await sleep(1000);
        }
    }));
    const seconds = (performance.now() - measureStart) / 1000;
    const endpoints = {};
    for (const [key, { times, errors }] of Object.entries(stats)) {
        times.sort((a, b) => a - b);
        endpoints[key] = { requests: times.length, errors, errorRate: errors / (times.length || 1), p95Ms: times[Math.max(0, Math.ceil(times.length * 0.95) - 1)] ?? null, rps: times.length / seconds };
    }
    process.send({ vus: clients.length, measureSeconds: Math.round(seconds), endpoints }, () => process.disconnect());
});
