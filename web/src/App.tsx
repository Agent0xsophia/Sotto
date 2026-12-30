import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WalletProvider } from "./lib/wallet";
import { TopBar } from "./components/TopBar";
import Landing from "./pages/Landing";
import Programs from "./pages/Programs";
const Create = lazy(() => import("./pages/Create"));
const ProgramDetail = lazy(() => import("./pages/ProgramDetail"));
const Auditor = lazy(() => import("./pages/Auditor"));
const Evidence = lazy(() => import("./pages/Evidence"));
const Playground = lazy(() => import("./pages/Playground"));
const Sandbox = lazy(() => import("./pages/Sandbox"));
const AttackLab = lazy(() => import("./pages/AttackLab"));

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 5_000, refetchOnWindowFocus: true } },
});

export default function App() {
  const loc = useLocation();
  return (
    <QueryClientProvider client={qc}>
      <WalletProvider>
        {loc.pathname !== "/" && <TopBar />}
        <Suspense fallback={<p className="container py-10">Loading…</p>}>
          <Routes key={loc.pathname}>
            <Route path="/" element={<Landing />} />
            <Route path="/programs" element={<Programs />} />
            <Route path="/programs/:id" element={<ProgramDetail />} />
            <Route path="/create" element={<Create />} />
            <Route path="/auditor" element={<Auditor />} />
            <Route path="/evidence" element={<Evidence />} />
            <Route path="/playground" element={<Playground />} />
            <Route path="/sandbox" element={<Sandbox />} />
            <Route path="/attack" element={<AttackLab />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </WalletProvider>
    </QueryClientProvider>
  );
}
