import instance from '../API/AxiosClient';
import type { ResponseApi } from '../type/axios';

// Gợi ý: Đổi tên thuộc tính thành camelCase (chuẩn JavaScript)
interface RevenueReportReq {
	startDate: string | null;
	endDate: string | null;
	productId?: number;
	employeeId?: number;
}
interface SimpleReportReq {
	startDate: string | null;
	endDate: string | null;
}

interface SalesByDayReportReq {
	year: number;
	month: number;
}

export const RevenueReport = (data: RevenueReportReq): Promise<ResponseApi> => {
	const apiParams = {
		StartDate: data.startDate,
		EndDate: data.endDate,
		ProductId: data.productId,
		EmployeeId: data.employeeId,
	};

	return instance.get('/report/flexible-revenue', {
		params: apiParams,
	});
};
export const SimpleReport = (data: SimpleReportReq): Promise<ResponseApi> => {
	const apiParams = {
		StartDate: data.startDate,
		EndDate: data.endDate,
	};

	return instance.get('/report/simple-report', {
		params: apiParams,
	});
};

export const RevenueByMonthReport = (
	data: SimpleReportReq
): Promise<ResponseApi> => {
	const apiParams = {
		StartDate: data.startDate,
		EndDate: data.endDate,
	};

	return instance.get('/report/revenue-by-month', {
		params: apiParams,
	});
};
export const RatioByCategoryReport = (
	data: SimpleReportReq
): Promise<ResponseApi> => {
	const apiParams = {
		StartDate: data.startDate,
		EndDate: data.endDate,
	};

	return instance.get('/report/ratio-by-category', {
		params: apiParams,
	});
};
export const SalesByDayReport = (
	data: SalesByDayReportReq
): Promise<ResponseApi> => {
	const apiParams = {
		year: data.year,
		month: data.month,
	};

	return instance.get('/report/orders-by-day', {
		params: apiParams,
	});
};
