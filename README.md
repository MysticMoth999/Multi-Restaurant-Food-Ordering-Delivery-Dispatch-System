# GoMeal — Multi-Restaurant Food Ordering & Delivery Dispatch System

[![CI](https://github.com/MysticMoth999/Multi-Restaurant-Food-Ordering-Delivery-Dispatch-System/actions/workflows/ci.yml/badge.svg)](https://github.com/MysticMoth999/Multi-Restaurant-Food-Ordering-Delivery-Dispatch-System/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/MysticMoth999/Multi-Restaurant-Food-Ordering-Delivery-Dispatch-System)](https://github.com/MysticMoth999/Multi-Restaurant-Food-Ordering-Delivery-Dispatch-System/releases/latest)

Hệ thống đặt món và điều phối giao hàng cho nhiều nhà hàng. Đồ án cuối kỳ môn Công nghệ phần mềm, nhóm 7, Khoa Công nghệ thông tin, Trường Đại học Tôn Đức Thắng. Giảng viên hướng dẫn: ThS. Võ Thị Kim Anh.

Web đặt món dùng chung cho nhiều nhà hàng trong một khu vực: tính phí giao theo quãng đường, voucher, thanh toán mô phỏng, điều phối tài xế gần nhất, thông báo và theo dõi đơn trên bản đồ.

- Báo cáo: [docs/bao-cao/](docs/bao-cao/)
- Bản phát hành: [v1.0](https://github.com/MysticMoth999/Multi-Restaurant-Food-Ordering-Delivery-Dispatch-System/releases/tag/v1.0)

## Thành viên

| Phụ trách | GitHub |
|---|---|
| Giao diện người dùng | [@honguyenkhoa2006-ops](https://github.com/honguyenkhoa2006-ops) |
| Backend và nghiệp vụ | [@Jouise-source](https://github.com/Jouise-source) |
| CSDL và truy vấn vị trí | [@MysticMoth999](https://github.com/MysticMoth999) |
| Kiểm thử và đảm bảo chất lượng | [@metu261](https://github.com/metu261) |

## Tính năng

| Vai trò | Làm được gì |
|---|---|
| Khách hàng | Tìm nhà hàng trong 5 km theo tên nhà hàng hoặc tên món; giỏ hàng có tùy chọn món và voucher; đặt COD hoặc thanh toán mô phỏng; theo dõi tài xế trên bản đồ |
| Quản lý nhà hàng | Thực đơn có ảnh và tùy chọn; sửa hồ sơ nhà hàng; xác nhận, chuẩn bị, báo sẵn sàng; hủy đơn có lý do |
| Tài xế | Bật trực tuyến, nhận hoặc bỏ qua lời mời 60 giây, lấy món, giao, xác nhận đã thu tiền mặt |
| Quản trị viên | Giám sát đơn, tạm ngưng nhà hàng, khóa tài xế, chỉnh giá xăng, quản lý voucher |

Công nghệ: HTML/CSS/JavaScript thuần · Node.js 24 + Express 5 · MySQL 8 (InnoDB, chỉ mục không gian) · Playwright · GitHub Actions.

## Chạy nhanh

Cần **Node.js 24+**, **MySQL Server 8** (Windows) và Internet (cài thư viện, bản đồ).

```powershell
git clone https://github.com/MysticMoth999/Multi-Restaurant-Food-Ordering-Delivery-Dispatch-System.git GoMeal
cd GoMeal
npm run setup
npm start
```

Mở **http://127.0.0.1:3000**. Mật khẩu chung `demo12345`: `khach@gomeal.vn`, `nhahang@gomeal.vn` (đến `nhahang5`, 5 nhà hàng Nhật, Việt, Ý, đồ uống), `taixe@gomeal.vn`, `admin@gomeal.vn`. Bản đồ vẽ đường đi theo đường phố; điền `GOOGLE_MAPS_API_KEY` trong `.env` để dùng Google Maps (xem [docs/HUONG-DAN-CHAY.md](docs/HUONG-DAN-CHAY.md)).

| Lệnh | Việc |
|---|---|
| `npm run setup` | Lần đầu trên mỗi máy: cài thư viện, tạo `.env`, bật MySQL riêng cổng 3307 (dữ liệu ở `%LOCALAPPDATA%\GoMealM3`), tạo CSDL và tài khoản, migration, dữ liệu demo. Chạy lại vẫn an toàn |
| `npm start` | Bật MySQL nếu đang tắt, chạy backend; backend phục vụ luôn giao diện |
| `npm run start:demo` | Không cần MySQL (dữ liệu trong RAM); dùng sau `npm run setup -- --no-db` |
| `npm run simulate -- --orders 4 --every 15` | Mô phỏng khách đặt đơn, nhà hàng xác nhận, tài xế chạy trên bản đồ |
| `npm test` | Test tự động: backend trên RAM và MySQL, API nghiệm thu, database |
| `npm run e2e` | Kịch bản giao diện Playwright cho bốn vai trò (lần đầu chạy `npm run e2e:install`) |
| `npm run coverage` / `npm run benchmark` / `npm run nfr05` | Coverage service (NFR-04) / đo tải (NFR-01) / đo độ trễ hiển thị (NFR-05) |

## Kết quả kiểm thử (v1.0)

| Hạng mục | Kết quả |
|---|---|
| Test nghiệp vụ (RAM và MySQL) | 33/33 |
| Test CSDL | 8/8 |
| Test API, gồm 210 ca phân quyền | 62/62 |
| E2E Playwright, bốn vai trò và màn hình 390 px | 23/23 |
| Coverage Order, Dispatch, Billing (NFR-04) | 96,85% dòng |
| p95 API đọc với 100 người dùng (NFR-01) | 21 / 28 / 29 ms |
| Trạng thái hiện trên màn hình (NFR-05) | p95 3,7 s |
| Không gán trùng tài xế (NFR-06) | 100/100 vòng |

## Cấu trúc repo

```
.
├── frontend/          Giao diện HTML/CSS/JS (khách, nhà hàng, tài xế, quản trị)
│   ├── *.html         7 trang
│   └── js/ css/ img/
├── backend/           @gomeal/backend — API Node.js + Express 5
│   ├── src/           app.js (controller), services/, adapters/, domain/
│   ├── test/          33 test nghiệp vụ (RAM và MySQL)
│   ├── scripts/       dữ liệu demo, mô phỏng vận hành
│   └── docs/          API.md, yêu cầu, kết quả test, audit
├── database/          @gomeal/database — MySQL 8
│   ├── sql/           schema.sql, 002_features.sql, seed_demo.sql, seed_load.sql
│   ├── src/           mysql-store.js (adapter, transaction, truy vấn vị trí)
│   ├── test/          8 test CSDL (rollback, tranh chấp đồng thời, restart)
│   ├── scripts/       migrate/seed, đo tải NFR-01, MySQL riêng cổng 3307
│   └── docs/          ERD, kết quả đo NFR
├── tests/             @gomeal/tests — test API nghiệm thu, Playwright E2E, đo NFR-05
├── docs/              Báo cáo, hướng dẫn chạy, bảng truy vết yêu cầu → code → test
├── scripts/           npm run setup / start / test cho cả repo
├── .github/           CI và phát hành (GitHub Actions), mẫu Pull Request, mẫu báo lỗi
├── package.json       npm workspaces: backend, database, tests
└── .env.example       Cấu hình mẫu (npm run setup tạo .env)
```

## Tài liệu

- [docs/README.md](docs/README.md) — mục lục tài liệu (báo cáo, hướng dẫn, API, ERD, kết quả kiểm thử)
- [docs/HUONG-DAN-CHAY.md](docs/HUONG-DAN-CHAY.md) — chạy, kịch bản demo, lỗi thường gặp
- [docs/TRUY-VET.md](docs/TRUY-VET.md) — yêu cầu FR/NFR được làm ở đâu, kiểm bằng test nào
- [CONTRIBUTING.md](CONTRIBUTING.md) — quy trình nhánh, Pull Request, bảo vệ `main`
