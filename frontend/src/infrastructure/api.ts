export class ApiError extends Error {
  constructor(public readonly status: number, detail: string, public readonly line?: number) {
    super(detail);
  }
}

const errorLabels: Record<string, string> = {
  vehicle_size_incompatible: 'Cỡ xe không phù hợp với giới hạn của điểm giao.',
  shared_resource_conflict: 'Tài nguyên không khả dụng trong khoảng thời gian đã chọn.',
  operations_schedule_conflict: 'Tài xế đã có lịch trong ngày hoặc xe đang được dùng trong khung giờ này.',
  operations_invalid_break: 'Giờ nghỉ phải nằm trong ca và không được chồng lấn.',
  operations_invalid_window: 'Vui lòng kiểm tra khung giờ và thông tin phân công.',
  operations_booking_duplicate: 'Mã đặt hẹn đã tồn tại.',
  operations_booking_csv_columns: 'Kiểm tra tên cột được ánh xạ trong tệp CSV.',
  operations_booking_csv_row: 'Dòng CSV không hợp lệ. Kiểm tra số cột và giờ theo HH:mm.',
  operations_booking_csv_empty: 'Tệp CSV chưa có dòng lịch hẹn.',
  operations_invalid_shipment: 'Dòng xuất hàng không khớp ngày hoặc điểm giao.',
  operations_invalid_master: 'Tài xế hoặc xe không khả dụng.',
  operations_invalid_booking: 'Vui lòng kiểm tra điểm giao, mã đặt hẹn và khung giờ.',
  shipment_confirmed: 'Ngày giao này đã xác nhận xuất hàng.',
  shipment_vehicle_dispatched: 'Xe hoặc lô hàng này đã xác nhận xuất hàng.',
  shipment_not_confirmed: 'Ngày giao này chưa xác nhận xuất hàng.',
  shipment_plan_stale: 'Bản điều xe đã thay đổi. Hãy chạy lại điều xe trước khi xác nhận.',
  shipment_route_violation: 'Bản điều xe có tuyến vi phạm ràng buộc.',
  shipment_unassigned: 'Còn lô hàng chưa được phân tuyến hợp lệ.',
  shipment_stock_invalid: 'Thiếu tồn hoặc cấu hình phân bổ chưa hợp lệ.',
  shipment_lot_acknowledgement_required: 'Vui lòng xác nhận chấp nhận lô thay thế.',
  shipment_transaction_conflict: 'Giao dịch bị xung đột. Vui lòng tải lại bản điều xe.',
  receipt_duplicate: 'Mã phiếu nhập đã tồn tại.',
  stock_master_unavailable: 'Sản phẩm, kho hoặc vị trí không khả dụng.',
  stock_owner_unsupported: 'Chủ hàng này chưa hỗ trợ tồn kho theo vị trí.',
  dispatch_config_required: 'Cần cấu hình kho xuất phát và thông số điều xe.',
  invalid_dispatch_config: 'Giờ kết thúc phải sau giờ xuất phát.',
  eligible_vehicles_required: 'Cần ít nhất một xe có cấu hình tải trọng hợp lệ.',
  dispatch_shipments_required: 'Chưa có lô hàng cho ngày giao này.',
  solver_unavailable: 'Không chạy được bộ giải điều xe.',
  solver_input_limit: 'Dữ liệu vượt giới hạn của bộ giải phát triển.',
  invalid_credentials: 'Vui lòng kiểm tra tên đăng nhập hoặc mật khẩu.',
  stale_revision: 'Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại danh sách.',
  master_conflict: 'Mã bị trùng hoặc có cập nhật đồng thời.',
  append_confirmation_required: 'Đã có dữ liệu của chủ hàng này cho cùng ngày giao. Vui lòng xác nhận nhập bổ sung.',
  unreadable_shipment_file: 'Không đọc được tệp. Vui lòng kiểm tra định dạng và bảng mã.',
  explicit_owner_required: 'Vui lòng chọn chủ hàng.',
  file_already_imported: 'Tệp này đã được nhập.',
  all_rows_already_imported: 'Không có dòng mới để nhập bổ sung.',
  invalid_import_rows: 'Vui lòng kiểm tra các dòng cần nhập và lỗi tương ứng.',
  intake_policy_pending: 'Đơn vị này chưa thể nhập dữ liệu.',
  tenant_access_denied: 'Bạn không có quyền truy cập đơn vị này.',
  permission_denied: 'Bạn không có quyền thực hiện thao tác này.',
};

export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? errorLabels[error.message] ?? `Thao tác thất bại (mã ${error.status}).`
    : 'Vui lòng kiểm tra kết nối hoặc dữ liệu đã nhập.';
}

export async function api<T>(path: string, tenant?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (tenant) headers.set('X-Tenant', tenant);
  if (typeof init.body === 'string') headers.set('Content-Type', 'application/json');
  const response = await fetch(`/api${path}`, { ...init, headers, credentials: 'same-origin' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = body.detail;
    throw new ApiError(response.status, typeof detail === 'string' ? detail : detail?.code ?? '',
      typeof detail?.line === 'number' ? detail.line : undefined);
  }
  return response.status === 204 ? undefined as T : response.json();
}
