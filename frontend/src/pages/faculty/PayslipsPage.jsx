import ResourcePage from "../../components/ResourcePage";
import { payrollColumns } from "../admin/AdminPages";

export default function PayslipsPage() {
  return (
    <ResourcePage title="Payslips" subtitle="Your monthly salary records." endpoint="/payroll/" itemName="payslip" canCreate={false} canEdit={false} canDelete={false} searchable={false} columns={payrollColumns(false)} />
  );
}
