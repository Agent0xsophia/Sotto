import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WalletProvider } from "./lib/wallet";
import { TopBar } from "./components/TopBar";
import Landing from "./pages/Landing";
import Programs from "./pages/Programs";
import Create from "./pages/Create";
import ProgramDetail from "./pages/ProgramDetail";
import Auditor from "./pages/Auditor";
import Evidence from "./pages/Evidence";
import Sandbox from "./pages/Sandbox";
import AttackLab from "./pages/AttackLab";

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 5_000, refetchOnWindowFocus: true } } });

export default function App() {
  const loc = useLocation();
  return (
    <QueryClientProvider client={qc}>
      <WalletProvider>
        {loc.pathname !== "/" && <TopBar />}
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/programs" element={<Programs />} />
          <Route path="/programs/:id" element={<ProgramDetail />} />
          <Route path="/create" element={<Create />} />
          <Route path="/auditor" element={<Auditor />} />
          <Route path="/evidence" element={<Evidence />} />
          <Route path="/sandbox" element={<Sandbox />} />
          <Route path="/attack" element={<AttackLab />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </WalletProvider>
    </QueryClientProvider>
  );
}
