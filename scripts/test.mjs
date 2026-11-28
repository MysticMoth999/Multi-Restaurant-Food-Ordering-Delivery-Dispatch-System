// npm test: chạy toàn bộ test tự động — backend (RAM và MySQL), API nghiệm thu (tests/) và database. Cần đã chạy npm run setup.
// Kịch bản giao diện chạy riêng bằng npm run e2e (cần npm run e2e:install một lần để tải Chromium).
import { step, run, config, ensureMysql } from "./common.mjs";

step("Backend: test nghiệp vụ trên bộ lưu RAM");
run("npm", ["test", "-w", "@gomeal/backend"]);
step("Nghiệm thu qua HTTP: phân quyền TC-07, tính tiền và voucher TC-10 (bộ lưu RAM)");
run("npm", ["test", "-w", "@gomeal/tests"]);
await ensureMysql(config());
step("Backend: test nghiệp vụ trên MySQL (schema test riêng của backend)");
run("npm", ["run", "test:mysql", "-w", "@gomeal/backend"]);
step("Database: test CSDL (schema test riêng, có 100 vòng tranh chấp, mất vài phút)");
run("npm", ["test", "-w", "@gomeal/database"]);
console.log("\nTất cả test đạt.");
