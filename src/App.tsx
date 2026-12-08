import React, { useEffect, useState } from "react";
import { AuthScreen } from "./components/AuthScreen";
import { BottomNav } from "./components/BottomNav";
import { DataVisualizationScreen } from "./components/DataVisualizationScreen";
import { DetailScreen } from "./components/DetailScreen";
import { EducationScreen } from "./components/EducationScreen";
import { HistoryScreen } from "./components/HistoryScreen";
import { HomeScreen } from "./components/HomeScreen";
import { Navbar } from "./components/Navbar";
import { ScanScreen } from "./components/ScanScreen";
import {
  INITIAL_TELEMETRIES,
  INITIAL_USER,
  MOCK_DIAGNOSTICS,
} from "./data/mockData";
import {
  ActiveTab,
  DiagnosticRecord,
  SensorTelemetry,
  UserProfile,
} from "./types";

const DIAGNOSTICS_STORAGE_KEY = "agrivision_diagnostics_v1";
const ACTIVE_TAB_STORAGE_KEY = "agrivision_active_tab_v1";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    try {
      const savedTab = sessionStorage.getItem(
        ACTIVE_TAB_STORAGE_KEY,
      ) as ActiveTab | null;
      if (
        savedTab &&
        [
          "beranda",
          "scan",
          "riwayat",
          "detail",
          "visualisasi",
          "edukasi",
          "akun",
        ].includes(savedTab)
      ) {
        return savedTab;
      }
    } catch {
      // Ignore storage access errors
    }
    return "beranda";
  });
  const [user, setUser] = useState<UserProfile>(INITIAL_USER);
  const [diagnostics, setDiagnostics] = useState<DiagnosticRecord[]>(() => {
    try {
      const raw = localStorage.getItem(DIAGNOSTICS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback to default mock diagnostics
    }
    return MOCK_DIAGNOSTICS;
  });
  const [telemetries, setTelemetries] =
    useState<SensorTelemetry[]>(INITIAL_TELEMETRIES);
  const [isStreaming, setIsStreaming] = useState<boolean>(true);
  const [streamSpeed, setStreamSpeed] = useState<number>(2000);
  const [isMobileFrame, setIsMobileFrame] = useState<boolean>(false);
  const [selectedDiagnosisId, setSelectedDiagnosisId] = useState<string | null>(
    null,
  );

  // Persist activeTab in sessionStorage so page reload preserves current screen
  useEffect(() => {
    try {
      sessionStorage.setItem(ACTIVE_TAB_STORAGE_KEY, activeTab);
    } catch {
      // Ignore storage errors
    }
  }, [activeTab]);

  // Persist diagnostics (including verification status) in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        DIAGNOSTICS_STORAGE_KEY,
        JSON.stringify(diagnostics),
      );
    } catch {
      // Ignore quota or storage errors
    }
  }, [diagnostics]);

  // Real-time sensor telemetry stream simulator
  useEffect(() => {
    if (!isStreaming) return;

    const interval = setInterval(() => {
      setTelemetries((prev) => {
        const last = prev[prev.length - 1];
        const now = new Date();
        const timeStr = now.toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });

        // Dynamic fluctuations around real environmental patterns
        const dMoisture = (Math.random() - 0.48) * 3.5;
        const newMoisture = Math.min(
          96,
          Math.max(55, Math.round((last?.leafMoisture || 75) + dMoisture)),
        );

        const dTemp = (Math.random() - 0.5) * 0.4;
        const newTemp = +Math.min(
          34,
          Math.max(24, (last?.ambientTemp || 28.5) + dTemp),
        ).toFixed(1);

        const dLight = (Math.random() - 0.5) * 4;
        const newLight = Math.min(
          105,
          Math.max(45, Math.round((last?.lightIndexLux || 80) + dLight)),
        );

        const dHumidity = (Math.random() - 0.5) * 2;
        const newHumidity = Math.min(
          95,
          Math.max(50, Math.round((last?.airHumidity || 75) + dHumidity)),
        );

        // Risk is higher if leaf moisture and air humidity are high
        const moistureFactor = (newMoisture - 50) * 0.8;
        const riskCalc = Math.min(
          95,
          Math.max(30, Math.round(moistureFactor + Math.random() * 10)),
        );

        const blocks = ["Blok B", "Blok A", "Blok C"];
        const randomBlock = blocks[Math.floor(Math.random() * blocks.length)];

        const newPoint: SensorTelemetry = {
          timestamp: timeStr,
          timeVal: Date.now(),
          leafMoisture: newMoisture,
          ambientTemp: newTemp,
          lightIndexLux: newLight,
          airHumidity: newHumidity,
          lesionRiskScore: riskCalc,
          activeBlock: randomBlock,
        };

        // Keep rolling buffer of 24 points for clean chart rendering
        const updated = [...prev, newPoint];
        if (updated.length > 24) {
          return updated.slice(updated.length - 24);
        }
        return updated;
      });
    }, streamSpeed);

    return () => clearInterval(interval);
  }, [isStreaming, streamSpeed]);

  const handleNewScan = (record: DiagnosticRecord) => {
    setDiagnostics((prev) => [record, ...prev]);
    setSelectedDiagnosisId(record.id);
  };

  const handleSelectDiagnosis = (record: DiagnosticRecord) => {
    setSelectedDiagnosisId(record.id);
  };

  const handleDeleteDiagnosis = (diagnosisId: string) => {
    setDiagnostics((prev) => {
      const next = prev.filter((item) => item.id !== diagnosisId);
      return next.length > 0 ? next : prev;
    });
    if (selectedDiagnosisId === diagnosisId) {
      setSelectedDiagnosisId(null);
    }
  };

  const handleVerifyDiagnosis = (
    diagnosisId: string,
    feedback: "Sesuai" | "Ragu" | "Beda",
  ) => {
    setDiagnostics((prev) =>
      prev.map((item) =>
        item.id === diagnosisId
          ? {
              ...item,
              feedback,
              isVerified: feedback === "Sesuai",
            }
          : item,
      ),
    );
  };

  const handleUploadData = (newPoints: SensorTelemetry[]) => {
    setTelemetries((prev) => [...prev, ...newPoints].slice(-30));
  };

  const latestDiagnosis = diagnostics[0] || MOCK_DIAGNOSTICS[0];
  const activeDiagnosis =
    (selectedDiagnosisId &&
      diagnostics.find((d) => d.id === selectedDiagnosisId)) ||
    latestDiagnosis;

  return (
    <div className="min-h-screen bg-[#F6F5F0] text-[#14261C] flex flex-col selection:bg-[#D7EFE0] selection:text-[#123F23]">
      {/* Top Universal Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        isMobileFrame={isMobileFrame}
        setIsMobileFrame={setIsMobileFrame}
        isStreaming={isStreaming}
      />

      {/* Main Content Area */}
      <main className="flex-1 pt-16 sm:pt-17 pb-18 lg:pb-6 px-3 sm:px-5">
        {isMobileFrame ? (
          /* Mobile Device Frame Simulation on Desktop */
          <div className="flex justify-center items-start py-1">
            <div className="w-full max-w-[390px] bg-[#F6F5F0] rounded-[32px] shadow-[0_14px_40px_rgba(20,38,28,0.15)] border-[7px] border-[#1D2A22] overflow-hidden relative h-[720px] flex flex-col">
              {/* Phone Speaker Notch */}
              <div className="w-24 h-3.5 bg-[#1D2A22] mx-auto rounded-b-xl flex items-center justify-center mb-0.5 flex-shrink-0">
                <div className="w-10 h-1 rounded-full bg-[#4A5A4E]"></div>
              </div>

              {/* Mobile Screen Body */}
              <div className="flex-1 overflow-y-auto px-3 pt-1.5 pb-18">
                {activeTab === "beranda" && (
                  <HomeScreen
                    setActiveTab={setActiveTab}
                    latestDiagnosis={latestDiagnosis}
                    user={user}
                  />
                )}
                {activeTab === "scan" && (
                  <ScanScreen
                    setActiveTab={setActiveTab}
                    onNewScan={handleNewScan}
                  />
                )}
                {activeTab === "riwayat" && (
                  <HistoryScreen
                    diagnostics={diagnostics}
                    telemetries={telemetries}
                    user={user}
                    setActiveTab={setActiveTab}
                    onSelectDiagnosis={handleSelectDiagnosis}
                    onDeleteDiagnosis={handleDeleteDiagnosis}
                  />
                )}
                {activeTab === "detail" && (
                  <DetailScreen
                    diagnosis={activeDiagnosis}
                    setActiveTab={setActiveTab}
                    telemetries={telemetries}
                    user={user}
                    onVerify={handleVerifyDiagnosis}
                  />
                )}
                {activeTab === "visualisasi" && (
                  <DataVisualizationScreen
                    telemetries={telemetries}
                    diagnostics={diagnostics}
                    user={user}
                    isStreaming={isStreaming}
                    setIsStreaming={setIsStreaming}
                    streamSpeed={streamSpeed}
                    setStreamSpeed={setStreamSpeed}
                    onUploadData={handleUploadData}
                  />
                )}
                {activeTab === "edukasi" && <EducationScreen />}
                {activeTab === "akun" && (
                  <AuthScreen user={user} setUser={setUser} />
                )}
              </div>

              {/* Bottom Phone Bar inside simulator */}
              <BottomNav
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                inMobileFrame
              />
            </div>
          </div>
        ) : (
          /* Full Responsive View (Fits Mobile through Desktop) */
          <div className="max-w-5xl mx-auto w-full">
            {activeTab === "beranda" && (
              <HomeScreen
                setActiveTab={setActiveTab}
                latestDiagnosis={latestDiagnosis}
                user={user}
              />
            )}
            {activeTab === "scan" && (
              <ScanScreen
                setActiveTab={setActiveTab}
                onNewScan={handleNewScan}
              />
            )}
            {activeTab === "riwayat" && (
              <HistoryScreen
                diagnostics={diagnostics}
                telemetries={telemetries}
                user={user}
                setActiveTab={setActiveTab}
                onSelectDiagnosis={handleSelectDiagnosis}
                onDeleteDiagnosis={handleDeleteDiagnosis}
              />
            )}
            {activeTab === "detail" && (
              <DetailScreen
                diagnosis={activeDiagnosis}
                setActiveTab={setActiveTab}
                telemetries={telemetries}
                user={user}
                onVerify={handleVerifyDiagnosis}
              />
            )}
            {activeTab === "visualisasi" && (
              <DataVisualizationScreen
                telemetries={telemetries}
                diagnostics={diagnostics}
                user={user}
                isStreaming={isStreaming}
                setIsStreaming={setIsStreaming}
                streamSpeed={streamSpeed}
                setStreamSpeed={setStreamSpeed}
                onUploadData={handleUploadData}
              />
            )}
            {activeTab === "edukasi" && <EducationScreen />}
            {activeTab === "akun" && (
              <AuthScreen user={user} setUser={setUser} />
            )}
          </div>
        )}
      </main>

      {/* Bottom Floating Navigation for Mobile screens */}
      {!isMobileFrame && (
        <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} />
      )}
    </div>
  );
}
