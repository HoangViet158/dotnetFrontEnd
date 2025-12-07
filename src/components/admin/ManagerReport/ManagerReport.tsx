'use client';
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
	Card,
	Col,
	Row,
	Statistic,
	Typography,
	Space,
	Divider,
	DatePicker,
	Button,
	message,
	Spin,
	Empty,
} from 'antd';
import { Line, Pie, Column } from '@ant-design/plots';
import {
	DollarOutlined,
	ShoppingCartOutlined,
	UserOutlined,
	BarChartOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore';

// Import service
import {
	RatioByCategoryReport,
	RevenueByMonthReport,
	SimpleReport,
} from '../../../services/Report';

// Kích hoạt plugin
dayjs.extend(isSameOrAfter);
dayjs.extend(isSameOrBefore);

const { Title } = Typography;
const { RangePicker } = DatePicker;

// =====================
// INTERFACES
// =====================
interface IDataSimpleReport {
	totalRevenue: number;
	totalOrders: number;
	growthRate: number;
	newCustomers: number;
}
interface IDataRevenueByMonthReport {
	year: number;
	monthlyRevenues: IMonthlyRevenue[];
}
// CẬP NHẬT: Thêm orders vào interface này
interface IMonthlyRevenue {
	month: number;
	revenue: number;
	orders: number; // <--- Thêm trường này (Backend cần trả về)
}
interface IDataRatio {
	type: string;
	value: number;
}

const ManagerReport: React.FC = () => {
	// =====================
	// STATE & VARIABLES
	// =====================
	const [loading, setLoading] = useState(false);

	const [selectedRange, setSelectedRange] = useState<
		[dayjs.Dayjs, dayjs.Dayjs]
	>([dayjs().startOf('year'), dayjs().endOf('year')]);

	const [pickerValue, setPickerValue] = useState<[dayjs.Dayjs, dayjs.Dayjs]>([
		dayjs().startOf('year'),
		dayjs().endOf('year'),
	]);

	const [simpleReport, setSimpleReport] = useState<IDataSimpleReport | null>(
		null
	);
	const [revenueReport, setRevenueReport] =
		useState<IDataRevenueByMonthReport | null>(null);
	const [ratioReport, setRatioReport] = useState<IDataRatio[] | []>([]);

	// =====================
	// FETCH DATA
	// =====================
	const fetchData = useCallback(
		async (start: dayjs.Dayjs, end: dayjs.Dayjs) => {
			setLoading(true);
			try {
				// Lưu ý: Chúng ta bỏ SalesByDayReport vì bây giờ chỉ view theo tháng
				const [resSimple, ratio, resRevenue] = await Promise.all([
					SimpleReport({
						startDate: start.format('YYYY-MM'),
						endDate: end.format('YYYY-MM'),
					}),
					RatioByCategoryReport({
						startDate: start.format('YYYY-MM'),
						endDate: end.format('YYYY-MM'),
					}),
					RevenueByMonthReport({
						startDate: start.format('YYYY-MM'),
						endDate: end.format('YYYY-MM'),
					}),
				]);

				if (resSimple.success) setSimpleReport(resSimple.data);

				if (resRevenue.success) {
					// Giả lập dữ liệu orders nếu API chưa có (Để code không bị lỗi khi chạy thử)
					// TODO: Xóa đoạn map này khi Backend đã trả về field 'orders' chuẩn
					const processedData: IDataRevenueByMonthReport = {
						...resRevenue.data,
						monthlyRevenues: resRevenue.data.monthlyRevenues.map(
							// eslint-disable-next-line @typescript-eslint/no-explicit-any
							(item: any) => ({
								...item,
								// Nếu API chưa trả về orders, ta lấy doanh thu chia tạm cho 500k để ra số đơn giả định
								orders: item.orders || Math.floor(item.revenue / 500000),
							})
						),
					};
					setRevenueReport(processedData);
				}
				if (ratio.success && Array.isArray(ratio.data.ratios)) {
					console.log('adwdad');
					// Map lại dữ liệu để đảm bảo đúng tên trường (type, value) và kiểu số
					const processedRatio: IDataRatio[] = ratio.data.ratios.map(
						// eslint-disable-next-line @typescript-eslint/no-explicit-any
						(item: any) => ({
							type: item.type || item.Type, // Chấp nhận cả viết hoa/thường
							value: Number(item.value || item.Value || 0), // Chắc chắn là số
						})
					);
					// Lọc bỏ những mục có giá trị <= 0 để biểu đồ không bị lỗi
					setRatioReport(processedRatio.filter((x) => Number(x.value) > 0));
				} else {
					console.log('kì vậy', ratio.success, Array.isArray(ratio.data));
				}
			} catch (error) {
				console.error(error);
				message.error('Lỗi tải dữ liệu.');
			} finally {
				setLoading(false);
			}
		},
		[]
	);

	useEffect(() => {
		fetchData(selectedRange[0], selectedRange[1]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const handleFilter = () => {
		if (!pickerValue || pickerValue.length < 2) {
			message.warning('Vui lòng chọn khoảng thời gian!');
			return;
		}
		setSelectedRange(pickerValue);
		fetchData(pickerValue[0], pickerValue[1]);
	};

	// =====================
	// LOGIC LỌC DỮ LIỆU CHUNG (QUAN TRỌNG)
	// =====================

	// Vì cả 2 chart đều dùng chung logic lọc theo tháng, ta dùng chung 1 biến này
	// =====================
	// LOGIC LỌC DỮ LIỆU (ĐÃ FIX LỖI LỆCH NGÀY)
	// =====================
	const chartMonthlyData = useMemo(() => {
		// 1. Kiểm tra dữ liệu đầu vào
		if (!revenueReport?.monthlyRevenues) return [];

		const [start, end] = selectedRange;
		const reportYear = revenueReport.year;

		return revenueReport.monthlyRevenues.filter((item) => {
			// --- KHẮC PHỤC LỖI LỆCH ---
			// Thay vì dùng .month(item.month - 1), ta tạo chuỗi ngày cố định ngày mùng 1.
			// Ví dụ: item.month = 2 -> "2025-02-01".
			// Cách này an toàn tuyệt đối, không quan tâm hôm nay là ngày bao nhiêu.
			const dateString = `${reportYear}-${String(item.month).padStart(
				2,
				'0'
			)}-01`;
			const itemDate = dayjs(dateString);

			// --- SO SÁNH ---
			// So sánh độ bao phủ theo đơn vị 'month'
			const isAfterStart = itemDate.isSameOrAfter(start, 'month');
			const isBeforeEnd = itemDate.isSameOrBefore(end, 'month');

			return isAfterStart && isBeforeEnd;
		});
	}, [revenueReport, selectedRange]);

	// =====================
	// CHART CONFIG
	// =====================

	// 1. Line Chart: Doanh thu (Revenue) theo Tháng
	const lineConfig = {
		data: chartMonthlyData,
		xField: 'month',
		yField: 'revenue',
		smooth: true,
		color: '#1677ff',
		xAxis: {
			title: { text: 'Tháng', style: { fontSize: 12, fill: '#666' } },
			label: { formatter: (v: string) => `T${v}` },
		},
		yAxis: {
			title: { text: 'Doanh thu (VND)', style: { fontSize: 12, fill: '#666' } },
			label: {
				formatter: (v: string) => {
					const val = Number(v);
					if (val >= 1000000) return `${(val / 1000000).toFixed(1)} tr`;
					return val.toLocaleString();
				},
			},
		},
		tooltip: {
			formatter: (datum: IMonthlyRevenue) => ({
				name: `Tháng ${datum.month}/${revenueReport?.year}`,
				value: `${datum.revenue.toLocaleString()} ₫`,
			}),
		},
		point: { size: 5, shape: 'diamond' },
	};

	// 2. Column Chart: Đơn hàng (Orders) theo Tháng
	const columnConfig = {
		data: chartMonthlyData, // Dùng chung nguồn dữ liệu
		xField: 'month', // Trục X vẫn là tháng
		yField: 'orders', // Trục Y đổi thành số đơn hàng
		color: 'l(270) 0:#ffffff 1:#52c41a', // Gradient xanh lá
		columnStyle: {
			radius: [4, 4, 0, 0],
		},
		xAxis: {
			label: { formatter: (v: string) => `T${v}` }, // Format giống Line chart
		},
		yAxis: {
			title: { text: 'Số lượng đơn', style: { fontSize: 12, fill: '#666' } },
			min: 0,
			interval: 1, // Số nguyên
		},
		tooltip: {
			formatter: (datum: IMonthlyRevenue) => ({
				name: `Đơn hàng T${datum.month}`,
				value: datum.orders,
			}),
		},
		// Hiện số trên đầu cột nếu ít dữ liệu
		label:
			chartMonthlyData.length < 15
				? {
						position: 'top',
						style: { fill: '#000', opacity: 0.6 },
				  }
				: undefined,
	};

	const pieConfig = {
		data: ratioReport,
		angleField: 'value',
		colorField: 'type',
		radius: 0.8,
		label: {
			type: 'outer',
			formatter: (item: IDataRatio) => {
				const percent =
					(item.value / ratioReport.reduce((s, x) => s + x.value, 0)) * 100;
				return `${item.type}: ${percent.toFixed(1)}%`;
			},
			style: {
				fontSize: 12,
			},
		},
		interactions: [{ type: 'element-active' }],
	};

	// =====================
	// RENDER
	// =====================
	return (
		<div style={{ padding: 24, background: '#f5f6fa', minHeight: '100vh' }}>
			<Title level={3} style={{ marginBottom: 24 }}>
				📊 Báo cáo & Thống kê bán hàng
			</Title>

			<Card style={{ marginBottom: 24 }} bordered={false}>
				<Space wrap>
					<span style={{ fontWeight: 500 }}>Chọn khoảng thời gian:</span>
					<RangePicker
						format='MM/YYYY'
						allowClear={false}
						value={pickerValue}
						onChange={(dates) =>
							dates && setPickerValue([dates[0]!, dates[1]!])
						}
						picker='month' // Mẹo: Nếu muốn chỉ chọn tháng, thêm props này (tuỳ chọn)
					/>
					<Button type='primary' onClick={handleFilter} loading={loading}>
						Xem báo cáo
					</Button>
				</Space>
			</Card>

			<Spin spinning={loading} tip='Đang tải dữ liệu...'>
				<Row gutter={[16, 16]}>
					<Col xs={24} sm={12} md={6}>
						<Card bordered={false} hoverable>
							<Statistic
								title='Tổng doanh thu'
								value={simpleReport?.totalRevenue || 0}
								// formatter={(val) =>
								// 	val ? `${(Number(val) / 1000000).toFixed(4)} tr` : '0'
								// }
								formatter={(value) => {
									const num = Number(value);

									if (isNaN(num) || num === 0) return '0';

									const formatter = new Intl.NumberFormat('vi-VN', {
										minimumFractionDigits: 0,
										maximumFractionDigits: 3,
									});

									// < 1 triệu → k
									if (num < 1_000_000) {
										return formatter.format(num / 1_000) + ' k';
									}

									// < 1 tỉ → triệu
									if (num < 1_000_000_000) {
										return formatter.format(num / 1_000_000) + ' tr';
									}

									// >= 1 tỉ → tỉ
									return formatter.format(num / 1_000_000_000) + ' tỉ';
								}}
								prefix={<DollarOutlined />}
								valueStyle={{ color: '#3f8600' }}
							/>
						</Card>
					</Col>
					<Col xs={24} sm={12} md={6}>
						<Card bordered={false} hoverable>
							<Statistic
								title='Tổng đơn hàng'
								value={simpleReport?.totalOrders || 0}
								prefix={<ShoppingCartOutlined />}
								valueStyle={{ color: '#1677ff' }}
							/>
						</Card>
					</Col>
					<Col xs={24} sm={12} md={6}>
						<Card bordered={false} hoverable>
							<Statistic
								title='Khách hàng mới'
								value={simpleReport?.newCustomers || 0}
								prefix={<UserOutlined />}
								valueStyle={{ color: '#722ed1' }}
							/>
						</Card>
					</Col>
					<Col xs={24} sm={12} md={6}>
						<Card bordered={false} hoverable>
							<Statistic
								title='Tăng trưởng'
								value={simpleReport?.growthRate || 0}
								suffix='%'
								prefix={<BarChartOutlined />}
								valueStyle={{ color: '#faad14' }}
							/>
						</Card>
					</Col>
				</Row>

				<Divider />

				<Row gutter={[16, 16]}>
					<Col xs={24} lg={16}>
						<Card
							title={`📈 Doanh thu các tháng (${selectedRange[0].format(
								'MM/YYYY'
							)} - ${selectedRange[1].format('MM/YYYY')})`}
							bordered={false}
						>
							{chartMonthlyData.length > 0 ? (
								<Line {...lineConfig} />
							) : (
								<Empty description='Không có dữ liệu' />
							)}
						</Card>
					</Col>
					<Col xs={24} lg={8}>
						<Card title='🏆 Tỷ lệ sản phẩm' bordered={false}>
							{/* Thêm điều kiện kiểm tra độ dài mảng */}
							{ratioReport.length > 0 ? (
								<Pie {...pieConfig} />
							) : (
								<Empty description='Không có dữ liệu danh mục' />
							)}
						</Card>
					</Col>
				</Row>

				<Divider />

				<Row gutter={[16, 16]}>
					<Col span={24}>
						<Card title='📦 Số lượng đơn hàng theo tháng' bordered={false}>
							{chartMonthlyData.length > 0 ? (
								<Column {...columnConfig} />
							) : (
								<Empty description='Không có dữ liệu đơn hàng' />
							)}
						</Card>
					</Col>
				</Row>
			</Spin>
		</div>
	);
};

export default ManagerReport;
