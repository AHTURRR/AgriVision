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
import { getCurrentUser, getDiagnoses, getTelemetries, getDevices, getFarms, getDashboardSummary, importTelemetries, deleteDiagnosis as deleteDiagnosisApi } from "./utils/api";
import { mapApiDiagnosisToRecord } from "./utils/diagnosis";
import {
  ActiveTab,
  DiagnosticRecord,
  SensorTelemetry,
  UserProfile,
} from "./types";

const ACTIVE_TAB_STORAGE_KEY = "agrivision_active_tab_v1";

function mapTelemetryRows(rows: any[]): SensorTelemetry[] {
  return rows.flatMap((row) => {
    const measuredAt = new Date(row.timestamp);
    const common = { timestamp: measuredAt.toLocaleTimeString('id-ID'), timeVal: measuredAt.getTime(), activeBlock: row.block?.name || '-', source: row.source || 'legacy' };
    if (row.sensor_type && row.value !== null && row.value !== undefined) {
      return [{ ...common, sensorType: row.sensor_type, value: Number(row.value), unit: row.unit || undefined }];
    }
    const legacy = [
      ['leaf_moisture', row.leaf_moisture, '%'], ['ambient_temp', row.ambient_temp, '°C'],
      ['light_index_lux', row.light_index_lux, 'lux'], ['air_humidity', row.air_humidity, '%'],
      ['lesion_risk_score', row.lesion_risk_score, '%'],
    ] as const;
    return legacy.filter(([, value]) => value !== null && value !== undefined).map(([sensorType, value, unit]) => ({ ...common, sensorType, value: Number(value), unit }));
  });
}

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
  const [user, setUser] = useState<UserProfile>({
    id: '', name: 'Pengguna', email: '', avatarUrl: '', role: 'Petani Lapangan',
    location: '', farmName: '', isAuthenticated: false,
  });
  const [diagnostics, setDiagnostics] = useState<DiagnosticRecord[]>([]);
  const [telemetries, setTelemetries] = useState<SensorTelemetry[]>([]);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);
  const [devices, setDevices] = useState<any[]>([]);
  const [farmBlocks, setFarmBlocks] = useState<{ id: number; name: string }[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<any>(null);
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

  useEffect(() => {
    const token = localStorage.getItem('agrivision_auth_token');
    if (!token) return;
    let cancelled = false;
    getCurrentUser({ token }).then(async (userResult) => {
      if (cancelled) return;
      const apiUser = userResult.data;
      setUser({
        id: String(apiUser.id), name: apiUser.name, email: apiUser.email, avatarUrl: '',
        role: apiUser.role === 'agronomist' ? 'Agronomis' : apiUser.role === 'field_officer' ? 'Petugas PPL' : 'Petani Lapangan',
        location: apiUser.location || '', farmName: apiUser.farm_name || '',
        isAuthenticated: true, oauthProvider: 'Sanctum Bearer', accessToken: token,
      });
      const [diagnosesResult, telemetryResult, devicesResult, farmsResult, dashboardResult] = await Promise.allSettled([getDiagnoses({ token }), getTelemetries(undefined, { token }), getDevices({ token }), getFarms({ token }), getDashboardSummary({ token })]);
      if (cancelled) return;
      const rows = diagnosesResult.status === 'fulfilled' ? diagnosesResult.value.data?.data || [] : [];
      setDiagnostics(rows.map((item: any) => mapApiDiagnosisToRecord(item)));
      if (telemetryResult.status === 'fulfilled') {
        const readings = telemetryResult.value.data?.data || [];
        setTelemetries(mapTelemetryRows(readings));
        setTelemetryError(null);
      } else {
        setTelemetryError('Data telemetri backend tidak dapat dimuat.');
      }
      if (devicesResult.status === 'fulfilled') setDevices(devicesResult.value.data || []);
      if (farmsResult.status === 'fulfilled') setFarmBlocks((farmsResult.value.data || []).flatMap((farm: any) => farm.blocks || []).map((block: any) => ({ id: block.id, name: block.name })));
      if (dashboardResult.status === 'fulfilled') setDashboardSummary(dashboardResult.value.data);
    }).catch(() => {
      if (!cancelled) localStorage.removeItem('agrivision_auth_token');
    });
    return () => { cancelled = true; };
  }, [user.isAuthenticated, user.id]);

  const handleNewScan = (record: DiagnosticRecord) => {
    setDiagnostics((prev) => [record, ...prev]);
    setSelectedDiagnosisId(record.id);
  };

  const handleSelectDiagnosis = (record: DiagnosticRecord) => {
    setSelectedDiagnosisId(record.id);
  };

  const handleDeleteDiagnosis = async (diagnosisId: string) => {
    const token = localStorage.getItem('agrivision_auth_token');
    if (!token) return;
    try {
      await deleteDiagnosisApi(diagnosisId, { token });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'Diagnosis gagal dihapus dari backend.');
      return;
    }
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

  const handleUploadData = async (newPoints: SensorTelemetry[], blockId: number) => {
    const token = localStorage.getItem('agrivision_auth_token');
    if (!token) throw new Error('Masuk ke akun untuk menyimpan data impor.');
    await importTelemetries(blockId, newPoints.map((point) => ({
      sensor_type: point.sensorType || 'unknown', value: Number(point.value), unit: point.unit || '',
      measured_at: new Date(point.timeVal).toISOString(),
    })), { token });
    const result = await getTelemetries(undefined, { token });
    const rows = result.data?.data || [];
    setTelemetries(mapTelemetryRows(rows));
  };

  const latestDiagnosis = diagnostics[0] || null;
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
                    summary={dashboardSummary}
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
                {activeTab === "detail" && (activeDiagnosis ? (
                  <DetailScreen
                    diagnosis={activeDiagnosis}
                    setActiveTab={setActiveTab}
                    telemetries={telemetries}
                    user={user}
                    onVerify={handleVerifyDiagnosis}
                  />
                ) : <p className="p-6 text-sm">Belum ada diagnosis yang dipilih.</p>)}
                {activeTab === "visualisasi" && (
                  <DataVisualizationScreen
                    telemetries={telemetries}
                    diagnostics={diagnostics}
                    user={user}
                    onUploadData={handleUploadData}
                    apiError={telemetryError}
                    devices={devices}
                    farmBlocks={farmBlocks}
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
                summary={dashboardSummary}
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
            {activeTab === "detail" && (activeDiagnosis ? (
              <DetailScreen
                diagnosis={activeDiagnosis}
                setActiveTab={setActiveTab}
                telemetries={telemetries}
                user={user}
                onVerify={handleVerifyDiagnosis}
              />
            ) : <p className="p-6 text-sm">Belum ada diagnosis yang dipilih.</p>)}
            {activeTab === "visualisasi" && (
              <DataVisualizationScreen
                telemetries={telemetries}
                diagnostics={diagnostics}
                user={user}
                onUploadData={handleUploadData}
                apiError={telemetryError}
                devices={devices}
                farmBlocks={farmBlocks}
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
