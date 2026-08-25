import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { 
  Activity, ArrowLeft, User, Scale, TrendingUp, 
  Zap, Heart, Target, Sliders, Brain, Dumbbell, Calendar, FileText, Award, BarChart2, Plus, LineChart
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';

interface EvaluationRecord {
  id: string;
  fecha: string;
  peso: number | null;
  altura: number | null;
  envergadura: number | null;
  porcentaje_grasa: number | null;
  porcentaje_musculo: number | null;
  imc: number | null;
  salto_sj: number | null;
  salto_cmj: number | null;
  fc_basal: number | null;
  kpis_deportivos: Record<string, any>;
  observaciones: string | null;
  evaluador?: { nombre: string; apellidos: string };
}

interface CustomKPI {
  id: string;
  nombre: string;
  categoria: string;
  unidad: string | null;
}

interface AthleteDetail {
  id: string;
  nombre_completo: string;
  apellidos: string;
  foto_url?: string;
  equipo_id: string;
  fecha_nacimiento?: string;
  posicion_campo?: string;
  equipo?: { nombre: string; codigo: string };
}

// Custom Interactive SVG Line Chart
function PerformanceLineChart({ 
  data, 
  valueKey, 
  labelKey = 'fecha', 
  color = '#10b981', 
  unit = '',
  title = '',
  description = ''
}: {
  data: EvaluationRecord[];
  valueKey: keyof EvaluationRecord;
  labelKey?: keyof EvaluationRecord;
  color?: string;
  unit?: string;
  title?: string;
  description?: string;
}) {
  const [hoveredPoint, setHoveredPoint] = useState<{ x: number; y: number; val: number; label: string } | null>(null);

  // Chronological order (oldest to newest)
  const sortedData = useMemo(() => {
    return [...data]
      .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime())
      .filter(d => d[valueKey] !== null && d[valueKey] !== undefined && !isNaN(Number(d[valueKey])))
      .map(d => ({
        label: String(d[labelKey]),
        val: Number(d[valueKey])
      }));
  }, [data, valueKey, labelKey]);

  if (sortedData.length === 0) {
    return (
      <div className="p-8 text-center bg-gray-50 dark:bg-white/5 rounded-2xl border border-dashed border-gray-200 dark:border-white/10 text-gray-400 text-xs italic">
        Sin datos suficientes para generar el gráfico de evolución.
      </div>
    );
  }

  const values = sortedData.map(d => d.val);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const paddingMargin = (maxVal - minVal) === 0 ? 5 : (maxVal - minVal) * 0.2;
  const min = Math.max(0, minVal - paddingMargin);
  const max = maxVal + paddingMargin;
  const range = max - min || 1;

  const width = 700;
  const height = 200;
  const paddingX = 40;
  const paddingY = 30;

  const points = sortedData.map((d, index) => {
    const x = sortedData.length === 1 
      ? width / 2 
      : paddingX + (index / (sortedData.length - 1)) * (width - 2 * paddingX);
    const y = height - paddingY - ((d.val - min) / range) * (height - 2 * paddingY);
    return { x, y, val: d.val, label: d.label };
  });

  const pathD = points.reduce((acc, p, i) => {
    return i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
  }, '');

  const areaD = sortedData.length > 1 
    ? `${pathD} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`
    : '';

  return (
    <div className="bg-white dark:bg-[#18181b] p-6 rounded-3xl border border-gray-100 dark:border-white/5 space-y-4 shadow-sm">
      <div className="flex justify-between items-start">
        <div>
          <h4 className="text-sm font-black text-gray-900 dark:text-white uppercase italic tracking-tight flex items-center gap-2">
            <LineChart size={16} className="text-emerald-500" /> {title}
          </h4>
          {description && <p className="text-[10px] text-gray-400 font-medium">{description}</p>}
        </div>
        <div className="text-right font-mono">
          <span className="text-xs font-bold text-gray-400 uppercase text-[9px] block">Último Valor</span>
          <span className="text-base font-black text-gray-900 dark:text-white" style={{ color }}>
            {points[points.length - 1].val} {unit}
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto pt-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id={`grad-${String(valueKey)}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line x1={paddingX} y1={paddingY} x2={width - paddingX} y2={paddingY} stroke="currentColor" className="text-gray-200 dark:text-white/10" strokeDasharray="3 3" />
          <line x1={paddingX} y1={height / 2} x2={width - paddingX} y2={height / 2} stroke="currentColor" className="text-gray-200 dark:text-white/10" strokeDasharray="3 3" />
          <line x1={paddingX} y1={height - paddingY} x2={width - paddingX} y2={height - paddingY} stroke="currentColor" className="text-gray-200 dark:text-white/10" />

          {/* Area Fill */}
          {sortedData.length > 1 && <path d={areaD} fill={`url(#grad-${String(valueKey)})`} />}

          {/* Path Line */}
          {sortedData.length > 1 && (
            <path d={pathD} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          )}

          {/* Data Points */}
          {points.map((p, i) => (
            <g key={i} className="group cursor-pointer" onMouseEnter={() => setHoveredPoint(p)}>
              <circle cx={p.x} cy={p.y} r="6" fill={color} stroke="#ffffff" strokeWidth="2.5" className="transition-all transform group-hover:scale-125" />
              
              {/* Value Tag Above Circle */}
              <text x={p.x} y={p.y - 12} textAnchor="middle" fill="currentColor" className="text-[10px] font-black fill-gray-900 dark:fill-white font-mono">
                {p.val}
              </text>

              {/* Date Label Below X Axis */}
              <text x={p.x} y={height - 8} textAnchor="middle" fill="currentColor" className="text-[8px] font-bold fill-gray-400">
                {p.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export default function AthletePerformanceHistory() {
  const { athleteId } = useParams<{ athleteId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();

  const [athlete, setAthlete] = useState<AthleteDetail | null>(null);
  const [evaluations, setEvaluations] = useState<EvaluationRecord[]>([]);
  const [customKpis, setCustomKpis] = useState<Record<string, CustomKPI>>({});
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [activeChartTab, setActiveChartTab] = useState<'imc' | 'potencia' | 'fisiologia'>('imc');
  const [loading, setLoading] = useState(true);

  // Determine Base Path for navigation
  const basePath = useMemo(() => {
    if (location.pathname.startsWith('/coach')) return '/coach/performance-lab';
    if (location.pathname.startsWith('/sports-dir')) return '/sports-dir/performance-lab';
    return '/club/performance-lab';
  }, [location.pathname]);

  useEffect(() => {
    if (athleteId && profile?.club_id) {
      loadAthleteHistory();
    }
  }, [athleteId, profile?.club_id]);

  async function loadAthleteHistory() {
    try {
      setLoading(true);
      if (!athleteId || !profile?.club_id) return;

      // 1. Fetch Athlete Details
      const { data: athData, error: athErr } = await supabase
        .from('deportistas')
        .select(`
          id, nombre_completo, apellidos, foto_url, equipo_id, fecha_nacimiento, posicion_campo,
          equipo:equipos(nombre, codigo)
        `)
        .eq('id', athleteId)
        .single();

      if (athErr) throw athErr;
      setAthlete(athData as any);

      // 2. Fetch KPIs map for club
      const { data: kpiData } = await supabase
        .from('performance_kpis')
        .select('id, nombre, categoria, unidad')
        .eq('club_id', profile.club_id);

      const kpiMap: Record<string, CustomKPI> = {};
      (kpiData || []).forEach(k => {
        kpiMap[k.id] = k;
      });
      setCustomKpis(kpiMap);

      // 3. Fetch Evaluations
      const { data: evalsData, error: evalsErr } = await supabase
        .from('performance_evaluaciones')
        .select(`
          *,
          evaluador:perfiles(nombre, apellidos)
        `)
        .eq('deportista_id', athleteId)
        .order('fecha', { ascending: false });

      if (evalsErr) throw evalsErr;
      setEvaluations(evalsData || []);

    } catch (err: any) {
      console.error("Error loading athlete performance history:", err);
    } finally {
      setLoading(false);
    }
  }

  // Available Years
  const availableYears = useMemo(() => {
    const years = new Set<number>();
    years.add(new Date().getFullYear());
    evaluations.forEach(e => {
      if (e.fecha) {
        years.add(new Date(e.fecha).getFullYear());
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [evaluations]);

  // Quarterly Metrics (Q1, Q2, Q3, Q4)
  const quarterlyMetrics = useMemo(() => {
    const quarters = [
      { name: 'Trimestre 1 (Q1)', code: 'Q1', months: [0, 1, 2], evals: [] as EvaluationRecord[] },
      { name: 'Trimestre 2 (Q2)', code: 'Q2', months: [3, 4, 5], evals: [] as EvaluationRecord[] },
      { name: 'Trimestre 3 (Q3)', code: 'Q3', months: [6, 7, 8], evals: [] as EvaluationRecord[] },
      { name: 'Trimestre 4 (Q4)', code: 'Q4', months: [9, 10, 11], evals: [] as EvaluationRecord[] },
    ];

    evaluations.forEach(ev => {
      const d = new Date(ev.fecha);
      if (d.getFullYear() === selectedYear) {
        const month = d.getMonth();
        const qObj = quarters.find(q => q.months.includes(month));
        if (qObj) {
          qObj.evals.push(ev);
        }
      }
    });

    return quarters.map(q => {
      const count = q.evals.length;
      const imcList = q.evals.map(e => e.imc).filter(Boolean) as number[];
      const avgIMC = imcList.length > 0 ? (imcList.reduce((a, b) => a + b, 0) / imcList.length).toFixed(2) : null;

      const cmjList = q.evals.map(e => e.salto_cmj).filter(Boolean) as number[];
      const avgCMJ = cmjList.length > 0 ? (cmjList.reduce((a, b) => a + b, 0) / cmjList.length).toFixed(1) : null;

      const fcList = q.evals.map(e => e.fc_basal).filter(Boolean) as number[];
      const avgFC = fcList.length > 0 ? Math.round(fcList.reduce((a, b) => a + b, 0) / fcList.length) : null;

      return {
        ...q,
        count,
        avgIMC,
        avgCMJ,
        avgFC
      };
    });
  }, [evaluations, selectedYear]);

  function getIMCCategory(imc: number | null) {
    if (!imc) return { text: 'Sin Registro', color: 'text-gray-400 bg-gray-100 dark:bg-white/10' };
    if (imc < 18.5) return { text: 'Bajo Peso', color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' };
    if (imc < 24.9) return { text: 'Normal / Óptimo', color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' };
    if (imc < 29.9) return { text: 'Sobrepeso Leve', color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' };
    return { text: 'Sobrepeso Elevado', color: 'text-rose-500 bg-rose-50 dark:bg-rose-950/40' };
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-8 animate-in fade-in">
      {/* BOTÓN VOLVER & ACCIONES */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Button
          onClick={() => navigate(basePath)}
          variant="outline"
          className="w-fit text-xs font-black uppercase tracking-wider italic rounded-2xl h-11 px-5 border-gray-200 dark:border-white/10 flex items-center gap-2"
        >
          <ArrowLeft size={16} /> Volver a Performance Lab
        </Button>

        {athlete && (
          <Button
            onClick={() => navigate(`${basePath}/new-evaluation/${athlete.id}`)}
            className="bg-emerald-500 hover:bg-emerald-600 text-white font-black italic uppercase text-xs rounded-2xl h-11 px-6 shadow-lg shadow-emerald-500/20 flex items-center gap-2"
          >
            <Plus size={16} /> Nueva Evaluación para Deportista
          </Button>
        )}
      </div>

      {/* TARJETA CABECERA DEPORTISTA */}
      {athlete && (
        <div className="bg-gradient-to-br from-gray-900 via-gray-900 to-emerald-950 text-white p-8 rounded-[36px] border border-white/10 shadow-2xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-6">
            <div className="w-20 h-20 rounded-3xl bg-white/10 border-2 border-emerald-500/40 flex items-center justify-center overflow-hidden shadow-inner shrink-0">
              {athlete.foto_url ? (
                <img src={athlete.foto_url} alt={athlete.nombre_completo} className="w-full h-full object-cover" />
              ) : (
                <User size={36} className="text-emerald-400" />
              )}
            </div>
            <div className="space-y-1">
              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase text-[9px] tracking-widest font-black py-0.5">
                {athlete.equipo?.nombre || 'Plantel'}
              </Badge>
              <h1 className="text-3xl font-black italic uppercase tracking-tighter">
                {athlete.nombre_completo} {athlete.apellidos}
              </h1>
              <p className="text-xs text-gray-300 font-medium">
                Histórico Científico & Gráficos de Evolución ({evaluations.length} Controles)
              </p>
            </div>
          </div>

          {/* Selector de Año */}
          <div className="flex items-center gap-3 bg-white/5 p-4 rounded-3xl border border-white/10 backdrop-blur-md">
            <Calendar className="w-5 h-5 text-emerald-400" />
            <div className="flex flex-col">
              <span className="text-[9px] font-black uppercase tracking-widest text-gray-400">Año Histórico</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                className="bg-transparent text-sm font-black text-white focus:outline-none cursor-pointer"
              >
                {availableYears.map(y => (
                  <option key={y} value={y} className="bg-gray-900 text-white">{y}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* SECCIÓN 1: GRÁFICOS VISUALES DE EVOLUCIÓN */}
      <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 space-y-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 rounded-2xl">
              <TrendingUp size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
                Gráficos Visuales de Evolución
              </h2>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Curvas de tendencia bio-científicas a lo largo del tiempo
              </p>
            </div>
          </div>

          {/* Botones Selector de Gráfico */}
          <div className="flex items-center gap-2 bg-gray-100 dark:bg-white/5 p-1.5 rounded-2xl">
            <button
              onClick={() => setActiveChartTab('imc')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                activeChartTab === 'imc' 
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20' 
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              IMC & Peso
            </button>
            <button
              onClick={() => setActiveChartTab('potencia')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                activeChartTab === 'potencia' 
                  ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20' 
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              Potencia (Salto)
            </button>
            <button
              onClick={() => setActiveChartTab('fisiologia')}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                activeChartTab === 'fisiologia' 
                  ? 'bg-rose-500 text-white shadow-md shadow-rose-500/20' 
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
              }`}
            >
              FC Basal
            </button>
          </div>
        </div>

        {/* RENDER DEL GRÁFICO SELECCIONADO */}
        {activeChartTab === 'imc' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PerformanceLineChart
              data={evaluations}
              valueKey="imc"
              color="#10b981"
              unit="kg/m²"
              title="Curva de Evolución IMC"
              description="Índice de Masa Corporal a lo largo de las evaluaciones"
            />
            <PerformanceLineChart
              data={evaluations}
              valueKey="peso"
              color="#3b82f6"
              unit="kg"
              title="Evolución de Peso Corporal"
              description="Monitoreo de peso (kg) en cada fecha de control"
            />
          </div>
        )}

        {activeChartTab === 'potencia' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <PerformanceLineChart
              data={evaluations}
              valueKey="salto_cmj"
              color="#f59e0b"
              unit="cm"
              title="Salto CMJ (Countermovement)"
              description="Medición de fuerza explosiva en salto vertical"
            />
            <PerformanceLineChart
              data={evaluations}
              valueKey="salto_sj"
              color="#d97706"
              unit="cm"
              title="Salto SJ (Squat Jump)"
              description="Evaluación de fuerza concéntrica pura"
            />
          </div>
        )}

        {activeChartTab === 'fisiologia' && (
          <PerformanceLineChart
            data={evaluations}
            valueKey="fc_basal"
            color="#f43f5e"
            unit="bpm"
            title="Evolución de Frecuencia Cardíaca Basal"
            description="Control de recuperación y estrés metabólico en reposo (bpm)"
          />
        )}
      </div>

      {/* SECCIÓN 2: MÉTRICAS GENERALES POR TRIMESTRE (Q1, Q2, Q3, Q4) */}
      <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 rounded-2xl">
              <BarChart2 size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
                Métricas Generales Trimestrales ({selectedYear})
              </h2>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Evolución comparativa por trimestre del deportista
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quarterlyMetrics.map((q) => (
            <div 
              key={q.code}
              className={`p-6 rounded-3xl border transition-all space-y-4 ${
                q.count > 0 
                  ? 'bg-gradient-to-b from-gray-50 to-emerald-50/20 dark:from-white/5 dark:to-emerald-950/10 border-emerald-500/30' 
                  : 'bg-gray-50/50 dark:bg-white/5 border-gray-100 dark:border-white/5 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-widest text-gray-900 dark:text-white italic">
                  {q.code}
                </span>
                <Badge 
                  variant="default" 
                  className={`text-[8px] uppercase tracking-wider font-black ${
                    q.count > 0 ? 'bg-emerald-500 text-white' : 'bg-gray-200 text-gray-500 dark:bg-white/10'
                  }`}
                >
                  {q.count} {q.count === 1 ? 'Evaluación' : 'Evaluaciones'}
                </Badge>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400 font-bold uppercase text-[9px]">Prom. IMC</span>
                  <span className="font-mono font-black text-gray-900 dark:text-white">{q.avgIMC ? `${q.avgIMC} kg/m²` : '--'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400 font-bold uppercase text-[9px]">Potencia CMJ</span>
                  <span className="font-bold text-amber-500">{q.avgCMJ ? `${q.avgCMJ} cm` : '--'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-gray-400 font-bold uppercase text-[9px]">FC Basal</span>
                  <span className="font-bold text-rose-500">{q.avgFC ? `${q.avgFC} bpm` : '--'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECCIÓN 3: DETALLE DE EVALUACIONES REGISTRADAS */}
      <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-50 dark:bg-purple-950/40 text-purple-500 rounded-2xl">
              <FileText size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
                Histórico Detallado por Evaluación ({evaluations.length})
              </h2>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Desglose bio-científico y KPIs evaluados en cada fecha
              </p>
            </div>
          </div>
        </div>

        {evaluations.length === 0 ? (
          <div className="p-12 text-center bg-gray-50 dark:bg-white/5 rounded-3xl border border-dashed border-gray-200 dark:border-white/10 space-y-3">
            <Activity className="w-12 h-12 text-gray-300 mx-auto" />
            <h4 className="text-sm font-bold text-gray-900 dark:text-white uppercase italic">Sin evaluaciones registradas</h4>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              Aún no se han registrado evaluaciones en el Performance Lab para este deportista.
            </p>
            {athlete && (
              <Button
                onClick={() => navigate(`${basePath}/new-evaluation/${athlete.id}`)}
                className="bg-emerald-500 text-white font-black italic uppercase text-xs rounded-xl mt-2"
              >
                Registrar Primera Evaluación
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {evaluations.map((ev, index) => {
              const imcCat = getIMCCategory(ev.imc);
              const kpiKeys = ev.kpis_deportivos ? Object.keys(ev.kpis_deportivos) : [];

              return (
                <div 
                  key={ev.id} 
                  className="bg-gray-50 dark:bg-white/5 p-6 rounded-3xl border border-gray-100 dark:border-white/5 space-y-6 shadow-sm"
                >
                  {/* Encabezado Evaluación */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-200 dark:border-white/10 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center font-black font-mono text-xs">
                        #{evaluations.length - index}
                      </div>
                      <div>
                        <h4 className="text-base font-black italic text-gray-900 dark:text-white uppercase">
                          Evaluación del {ev.fecha}
                        </h4>
                        {ev.evaluador && (
                          <p className="text-[10px] font-bold text-gray-400 uppercase">
                            Evaluador: {ev.evaluador.nombre} {ev.evaluador.apellidos}
                          </p>
                        )}
                      </div>
                    </div>

                    <Badge variant="default" className={`text-[9px] font-black uppercase italic py-1 px-3 w-fit ${imcCat.color}`}>
                      IMC: {ev.imc ? `${ev.imc.toFixed(2)} (${imcCat.text})` : 'Sin IMC'}
                    </Badge>
                  </div>

                  {/* Fila Bio-Parámetros */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-white dark:bg-black/20 border border-gray-100 dark:border-white/5">
                    <div>
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 block mb-1">
                        Antropometría
                      </span>
                      <p className="text-xs font-black text-gray-900 dark:text-white">
                        {ev.peso ? `${ev.peso} kg` : '--'} / {ev.altura ? `${ev.altura} m` : '--'}
                      </p>
                      {ev.envergadura && (
                        <p className="text-[10px] text-gray-400 font-medium">Envergadura: {ev.envergadura} cm</p>
                      )}
                    </div>

                    <div>
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 block mb-1">
                        Composición Corporal
                      </span>
                      <p className="text-xs font-black text-emerald-500">
                        {ev.porcentaje_grasa ? `% Grasa: ${ev.porcentaje_grasa}%` : '--'}
                      </p>
                      {ev.porcentaje_musculo && (
                        <p className="text-[10px] text-gray-400 font-medium">% Músculo: {ev.porcentaje_musculo}%</p>
                      )}
                    </div>

                    <div>
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 block mb-1">
                        Potencia Explosiva
                      </span>
                      <p className="text-xs font-black text-amber-500">
                        {ev.salto_cmj ? `CMJ: ${ev.salto_cmj} cm` : ev.salto_sj ? `SJ: ${ev.salto_sj} cm` : '--'}
                      </p>
                      {ev.salto_sj && ev.salto_cmj && (
                        <p className="text-[10px] text-gray-400 font-medium">SJ: {ev.salto_sj} cm</p>
                      )}
                    </div>

                    <div>
                      <span className="text-[9px] font-black uppercase tracking-wider text-gray-400 block mb-1">
                        Fisiología Cardíaca
                      </span>
                      <p className="text-xs font-black text-rose-500">
                        {ev.fc_basal ? `${ev.fc_basal} bpm` : '--'}
                      </p>
                      <p className="text-[10px] text-gray-400 font-medium">FC Basal en reposo</p>
                    </div>
                  </div>

                  {/* KPIs Deportivos del Club Evaluados */}
                  {kpiKeys.length > 0 && (
                    <div className="space-y-3">
                      <span className="text-[10px] font-black uppercase tracking-wider text-purple-500 block">
                        KPIs Deportivos Evaluados en esta Fecha:
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {kpiKeys.map(kpiId => {
                          const kpiDef = customKpis[kpiId];
                          const val = ev.kpis_deportivos[kpiId];
                          return (
                            <div key={kpiId} className="p-3 rounded-xl bg-white dark:bg-black/20 border border-gray-100 dark:border-white/5 space-y-1">
                              <div className="flex justify-between items-center text-[10px] font-bold text-gray-500">
                                <span>{kpiDef?.nombre || 'KPI Deportivo'}</span>
                                <span className="font-black text-purple-500 font-mono text-xs">
                                  {val} {kpiDef?.unidad || ''}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Observaciones */}
                  {ev.observaciones && (
                    <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/40 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-300 leading-relaxed italic">
                      "<strong>Observaciones Tácticas:</strong> {ev.observaciones}"
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
