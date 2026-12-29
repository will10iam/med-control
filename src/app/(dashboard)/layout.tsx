import ProtecaoRota from "@/components/ProtecaoRota";

export default function DashboardLayout({
	children,
}: {
	children: React.ReactNode;
}) {
	return <ProtecaoRota>{children}</ProtecaoRota>;
}