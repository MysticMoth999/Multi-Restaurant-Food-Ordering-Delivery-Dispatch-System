# Kiểm thử nghiệm thu (`@gomeal/tests`)

Thư mục này kiểm hệ thống từ bên ngoài, qua HTTP và giao diện, theo các ca TC-01 đến TC-13 ở mục 6.1 của báo cáo. Test của người viết mã nằm ở `backend/test/` (33 test) và `database/test/` (8 test); bảng nối yêu cầu với mã nguồn và test ở [docs/TRUY-VET.md](../docs/TRUY-VET.md).

## Cấu trúc

| Thư mục | Nội dung | Lệnh (ở gốc repo) |
|---|---|---|
| `api-tests/` | 62 test qua HTTP trên backend chế độ dữ liệu RAM: ma trận phân quyền TC-07 (36 API cần đăng nhập, 210 ca), tính phí giao và voucher TC-10 | `npm run test:api` (cũng chạy trong `npm test`) |
| `e2e/` | 23 kịch bản Playwright cho bốn vai trò và bề rộng 390 px | `npm run e2e` |
| `nfr/nfr05.mjs` | Đo NFR-05: độ trễ hiển thị trạng thái đơn trong điều kiện tải NFR-01 | `npm run nfr05` |
| `results/` | `permission-matrix.md` (ghi lại mỗi lần chạy `api-tests`), `NFR-05-results.json` | |

## Chuẩn bị

```powershell
npm run setup        # nếu máy chưa cài thư viện và CSDL
npm run e2e:install  # một lần: tải Chromium cho Playwright
```

`npm run e2e` tự bật backend bằng `npm run start:demo` (dữ liệu trong RAM, sạch mỗi lần chạy) ở cổng 3000. Nếu cổng 3000 đang có server GoMeal chạy thì Playwright dùng luôn server đó; khi ấy nên là server `start:demo` vừa bật, vì kịch bản giả định dữ liệu mẫu ban đầu. Bản đồ lấy thư viện và ảnh nền từ Internet; riêng dịch vụ tìm đường được giả lập trong kịch bản bản đồ nên kết quả không phụ thuộc OSRM.

## Kịch bản E2E

| Tệp | Kịch bản | Ca |
|---|---|---|
| `login.spec.js` | Bốn tài khoản mẫu vào đúng trang theo vai trò; sai mật khẩu báo lỗi | TC-07 |
| `order-flow.spec.js` | Khách đặt COD có voucher → nhà hàng xác nhận, chuẩn bị, báo sẵn sàng → tài xế nhận, lấy món, giao, xác nhận thu tiền → khách thấy Hoàn thành và chuông thông báo | TC-01, TC-03, TC-04, TC-05, TC-11 |
| `customer-cancel.spec.js` | Khách tự hủy đơn còn chờ xác nhận | TC-06 |
| `menu-management.spec.js` | Quản lý thêm món có ảnh, mô tả, thành phần rồi ngừng bán; ảnh trên 2 MB và tệp không phải ảnh bị từ chối | TC-13 |
| `manager-options-profile.spec.js` | Quản lý thêm, sửa, tạm ngừng tùy chọn của món; sửa hồ sơ nhà hàng; khách tìm nhà hàng theo tên món | TC-13, FR-02 |
| `tracking-map.spec.js` | Bản đồ theo dõi tài xế từ lúc nhận đơn tới khi giao xong; đường đi theo đường phố; mất dịch vụ tìm đường thì vẽ đường thẳng có ghi chú; tài xế đang giao gửi vị trí 5 giây/lần | TC-12 |
| `admin.spec.js` | Tạm ngưng nhà hàng, khóa tài xế, đổi giá xăng, tạo và tắt voucher | TC-09 |
| `responsive.spec.js` | Bảy trang ở bề rộng 390 px không cuộn ngang, không lỗi console | Mục 6.7 |
| `smoke.spec.js` | Backend chạy và trang đăng nhập mở được | |

## Đo NFR-05

`npm run nfr05` chạy backend trên MySQL với bộ dữ liệu tải (100 nhà hàng, 2.000 món, 10.000 đơn), chạy 100 người dùng ảo của NFR-01 ở một tiến trình riêng, mở trang Đơn của tôi bằng Chromium rồi lần lượt đổi trạng thái đơn qua API. Mỗi lần đổi, script đo từ lúc API trả về (giao dịch đã commit) đến lúc nhãn trạng thái trên màn hình đổi theo; trước mỗi lần đổi nghỉ ngẫu nhiên 0–4 giây để thời điểm đổi rơi đều trong chu kỳ tải lại 4 giây của trang. Mức đạt: ít nhất 100 lần đo, p95 ≤ 5 giây. Kết quả, cấu hình máy và số liệu tải ghi ở `results/NFR-05-results.json`. Chạy xong script xóa các đơn đã tạo để bộ dữ liệu tải vẫn đúng 10.000 đơn.

## Lưu ý

- Test chỉ xóa dữ liệu ở các schema có đuôi `_test`; không chạy test trên CSDL demo `gomeal_m3`.
- Không chạy hai bộ test MySQL cùng lúc trên cùng một schema.
- Worker điều phối chạy 30 giây/lần, nhưng mỗi lần đổi trạng thái backend cũng điều phối ngay; kịch bản chờ lời mời tối đa 40 giây.
- Không commit `.env`, `uploads/`, `node_modules/`, video hay trace của Playwright (`test-results/`, `playwright-report/`).
