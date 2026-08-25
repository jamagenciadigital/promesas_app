import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { 
  Activity, ArrowLeft, Save, User, Scale, TrendingUp, 
  Zap, Heart, Target, Sliders, Brain, Dumbbell, CheckCircle2, AlertCircle
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';

interface CustomKPI {
  id: string;
  nombre: string;
  categoria: 'tecnica' | 'tactica' | 'psicologia' | 'fisica';
  disciplina: string;
  tipo_evaluacion: string;
  unidad: string | null;
  descripcion: string | null;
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

const CATEGORIES = [
  { id: 'tecnica', label: 'Técnica', icon: Target, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40' },
  { id: 'tactica', label: 'Táctica', icon: Sliders, color: 'text-purple-500 bg-purple-50 dark:bg-purple-950/40' },
  { id: 'psicologia', label: 'Psicología', icon: Brain, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' },
  { id: 'fisica', label: 'Física / Condición', icon: Dumbbell, color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' },
];

export default function NewPerformanceEvaluation() {
  const { athleteId } = useParams<{ athleteId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();

  const [athlete, setAthlete] = useState<AthleteDetail | null>(null);
  const [customKpis, setCustomKpis] = useState<CustomKPI[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Form State
  const [evalForm, setEvalForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    peso: '',
    altura: '',
    envergadura: '',
    porcentaje_grasa: '',
    porcentaje_musculo: '',
    salto_sj: '',
    salto_cmj: '',
    fc_basal: '',
    kpiValues: {} as Record<string, any>,
    observaciones: ''
  });

  // Determine Base Path for navigation back
  const basePath = useMemo(() => {
    if (location.pathname.startsWith('/coach')) return '/coach/performance-lab';
    if (location.pathname.startsWith('/sports-dir')) return '/sports-dir/performance-lab';
    return '/club/performance-lab';
  }, [location.pathname]);

  // Real-Time IMC Calculation
  const calculatedIMC = useMemo(() => {
    const p = parseFloat(evalForm.peso);
    const a = parseFloat(evalForm.altura);
    if (!isNaN(p) && !isNaN(a) && a > 0) {
      const imcVal = p / (a * a);
      return imcVal.toFixed(2);
    }
    return null;
  }, [evalForm.peso, evalForm.altura]);

  useEffect(() => {
    if (athleteId && profile?.club_id) {
      loadAthleteAndKpis();
    }
  }, [athleteId, profile?.club_id]);

  async function loadAthleteAndKpis() {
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

      // 2. Fetch Active Custom KPIs for Club
      const { data: kpiData } = await supabase
        .from('performance_kpis')
        .select('*')
        .eq('club_id', profile.club_id)
        .eq('activo', true)
        .order('categoria');

      const loadedKpis = kpiData || [];
      setCustomKpis(loadedKpis);

      // Initialize KPI default values (clean empty form)
      const initialValues: Record<string, any> = {};
      loadedKpis.forEach(k => {
        initialValues[k.id] = k.tipo_evaluacion === 'escala_1_10' ? '5' : '';
      });
      setEvalForm({
        fecha: new Date().toISOString().split('T')[0],
        peso: '',
        altura: '',
        envergadura: '',
        porcentaje_grasa: '',
        porcentaje_musculo: '',
        salto_sj: '',
        salto_cmj: '',
        fc_basal: '',
        kpiValues: initialValues,
        observaciones: ''
      });

    } catch (err: any) {
      console.error("Error loading athlete details for evaluation:", err);
      setToast({ message: "Error al cargar la información del deportista", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  function getIMCCategory(imc: number | null) {
    if (!imc) return { text: 'Sin Registro', color: 'text-gray-400 bg-gray-100' };
    if (imc < 18.5) return { text: 'Bajo Peso', color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' };
    if (imc < 24.9) return { text: 'Normal / Óptimo', color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' };
    if (imc < 29.9) return { text: 'Sobrepeso Leve', color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' };
    return { text: 'Sobrepeso Elevado', color: 'text-rose-500 bg-rose-50 dark:bg-rose-950/40' };
  }

  async function handleSaveEvaluation(e: React.FormEvent) {
    e.preventDefault();
    if (!athleteId || !profile?.club_id) return;

    try {
      setSaving(true);
      const pesoVal = parseFloat(evalForm.peso) || null;
      const alturaVal = parseFloat(evalForm.altura) || null;
      let imcVal: number | null = null;

      if (pesoVal && alturaVal && alturaVal > 0) {
        imcVal = parseFloat((pesoVal / (alturaVal * alturaVal)).toFixed(2));
      }

      const payload = {
        club_id: profile.club_id,
        deportista_id: athleteId,
        equipo_id: athlete?.equipo_id || null,
        evaluador_id: profile.id,
        fecha: evalForm.fecha,
        peso: pesoVal,
        altura: alturaVal,
        envergadura: parseFloat(evalForm.envergadura) || null,
        porcentaje_grasa: parseFloat(evalForm.porcentaje_grasa) || null,
        porcentaje_musculo: parseFloat(evalForm.porcentaje_musculo) || null,
        imc: imcVal,
        salto_sj: parseFloat(evalForm.salto_sj) || null,
        salto_cmj: parseFloat(evalForm.salto_cmj) || null,
        fc_basal: parseInt(evalForm.fc_basal, 10) || null,
        kpis_deportivos: evalForm.kpiValues,
        observaciones: evalForm.observaciones.trim() || null
      };

      const { error } = await supabase
        .from('performance_evaluaciones')
        .insert([payload]);

      if (error) throw error;

      setToast({ message: "Evaluación registrada exitosamente", type: "success" });
      setTimeout(() => {
        navigate(basePath);
      }, 1000);
    } catch (err: any) {
      console.error("Error saving evaluation:", err);
      setToast({ message: err.message || "Error al guardar la evaluación", type: "error" });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-8 animate-in fade-in">
      {/* Toast Notification */}
      {toast && (
        <div className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between shadow-lg ${
          toast.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-4 opacity-80 hover:opacity-100">✕</button>
        </div>
      )}

      {/* BOTÓN VOLVER & ENCABEZADO DE EVALUACIÓN */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Button
          onClick={() => navigate(basePath)}
          variant="outline"
          className="w-fit text-xs font-black uppercase tracking-wider italic rounded-2xl h-11 px-5 border-gray-200 dark:border-white/10 flex items-center gap-2"
        >
          <ArrowLeft size={16} /> Volver a Performance Lab
        </Button>
        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
          Formulario Completo de Evaluación Bio-Científica
        </span>
      </div>

      {/* TARJETA DE INFORMACIÓN DEL DEPORTISTA */}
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
              {athlete.posicion_campo && (
                <p className="text-xs text-gray-300 font-medium">
                  Posición: <strong className="text-white">{athlete.posicion_campo}</strong>
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 bg-white/5 p-4 rounded-3xl border border-white/10 backdrop-blur-md">
            <Activity className="w-8 h-8 text-emerald-400" />
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-gray-400">Registro de Evaluación</p>
              <p className="text-xs font-bold text-white italic">Nivel Científico & KPIs Club</p>
            </div>
          </div>
        </div>
      )}

      {/* FORMULARIO COMPLETO EN PÁGINA DEDICADA */}
      <form onSubmit={handleSaveEvaluation} className="space-y-8">
        {/* FECHA Y CONFIGURACIÓN */}
        <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 shadow-sm space-y-4">
          <div className="max-w-xs">
            <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
              Fecha de la Evaluación *
            </label>
            <Input
              type="date"
              required
              value={evalForm.fecha}
              onChange={(e) => setEvalForm(prev => ({ ...prev, fecha: e.target.value }))}
              className="font-bold"
            />
          </div>
        </div>

        {/* SECCIÓN 1: BIO-PARÁMETROS INAMOVIBLES */}
        <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 shadow-sm space-y-6">
          <div className="flex items-center gap-3 border-b border-gray-100 dark:border-white/5 pb-4">
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 rounded-2xl">
              <Scale size={24} />
            </div>
            <div>
              <h3 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
                1. Bio-Parámetros Científicos Universales
              </h3>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Antropometría, Composición Corporal, Potencia Explosiva y Fisiología
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Peso */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                Peso (kg) *
              </label>
              <Input
                type="number"
                step="0.1"
                required
                placeholder="Ej: 68.5"
                value={evalForm.peso}
                onChange={(e) => setEvalForm(prev => ({ ...prev, peso: e.target.value }))}
                className="font-mono font-bold text-base h-12"
              />
            </div>

            {/* Altura */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                Altura (m) *
              </label>
              <Input
                type="number"
                step="0.01"
                required
                placeholder="Ej: 1.75"
                value={evalForm.altura}
                onChange={(e) => setEvalForm(prev => ({ ...prev, altura: e.target.value }))}
                className="font-mono font-bold text-base h-12"
              />
            </div>

            {/* IMC AUTO-CALCULADO */}
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-emerald-500 mb-1">
                IMC Auto-calculado (kg/m²)
              </label>
              <div className="h-12 px-5 rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/20 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 font-mono font-black text-lg flex items-center justify-between shadow-inner">
                <span>{calculatedIMC || '--'}</span>
                {calculatedIMC && (
                  <Badge variant="default" className={`text-[9px] font-black uppercase italic py-1 px-3 ${getIMCCategory(parseFloat(calculatedIMC)).color}`}>
                    {getIMCCategory(parseFloat(calculatedIMC)).text}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                Envergadura (cm)
              </label>
              <Input
                type="number"
                step="0.5"
                placeholder="Ej: 178"
                value={evalForm.envergadura}
                onChange={(e) => setEvalForm(prev => ({ ...prev, envergadura: e.target.value }))}
                className="h-12 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                % Grasa Corporal
              </label>
              <Input
                type="number"
                step="0.1"
                placeholder="Ej: 12.4"
                value={evalForm.porcentaje_grasa}
                onChange={(e) => setEvalForm(prev => ({ ...prev, porcentaje_grasa: e.target.value }))}
                className="h-12 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                % Masa Muscular
              </label>
              <Input
                type="number"
                step="0.1"
                placeholder="Ej: 46.2"
                value={evalForm.porcentaje_musculo}
                onChange={(e) => setEvalForm(prev => ({ ...prev, porcentaje_musculo: e.target.value }))}
                className="h-12 font-bold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-amber-500 mb-1">
                Salto SJ (Squat Jump - cm)
              </label>
              <Input
                type="number"
                step="0.1"
                placeholder="Ej: 32.5"
                value={evalForm.salto_sj}
                onChange={(e) => setEvalForm(prev => ({ ...prev, salto_sj: e.target.value }))}
                className="h-12 font-bold border-amber-300 dark:border-amber-900"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-amber-500 mb-1">
                Salto CMJ (Countermovement - cm)
              </label>
              <Input
                type="number"
                step="0.1"
                placeholder="Ej: 36.8"
                value={evalForm.salto_cmj}
                onChange={(e) => setEvalForm(prev => ({ ...prev, salto_cmj: e.target.value }))}
                className="h-12 font-bold border-amber-300 dark:border-amber-900"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-rose-500 mb-1">
                FC Basal (bpm - Frecuencia Cardíaca)
              </label>
              <Input
                type="number"
                placeholder="Ej: 54"
                value={evalForm.fc_basal}
                onChange={(e) => setEvalForm(prev => ({ ...prev, fc_basal: e.target.value }))}
                className="h-12 font-bold border-rose-300 dark:border-rose-900"
              />
            </div>
          </div>
        </div>

        {/* SECCIÓN 2: KPIS DEPORTIVOS DEL CLUB */}
        {customKpis.length > 0 && (
          <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 shadow-sm space-y-6">
            <div className="flex items-center gap-3 border-b border-gray-100 dark:border-white/5 pb-4">
              <div className="p-3 bg-purple-50 dark:bg-purple-950/40 text-purple-500 rounded-2xl">
                <Target size={24} />
              </div>
              <div>
                <h3 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
                  2. KPIs Deportivos del Club ({customKpis.length})
                </h3>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Evaluación de Técnica, Táctica, Psicología y Física
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {customKpis.map(kpi => (
                <div key={kpi.id} className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-black text-gray-900 dark:text-white uppercase italic">
                      {kpi.nombre}
                    </label>
                    <Badge variant="default" className="text-[8px] uppercase tracking-wider py-0.5">{kpi.categoria}</Badge>
                  </div>

                  {kpi.descripcion && (
                    <p className="text-xs text-gray-500 italic">{kpi.descripcion}</p>
                  )}
                  
                  {kpi.tipo_evaluacion === 'escala_1_10' ? (
                    <div className="space-y-2 pt-2">
                      <div className="flex justify-between items-center text-xs font-bold text-gray-500">
                        <span>Min (1)</span>
                        <span className="text-base font-black text-purple-500">
                          {evalForm.kpiValues[kpi.id] || 5} / 10
                        </span>
                        <span>Max (10)</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="10"
                        value={evalForm.kpiValues[kpi.id] || 5}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEvalForm(prev => ({
                            ...prev,
                            kpiValues: { ...prev.kpiValues, [kpi.id]: val }
                          }));
                        }}
                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-purple-500"
                      />
                    </div>
                  ) : (
                    <Input
                      placeholder={`Valor (${kpi.unidad || 'Calificación'})`}
                      value={evalForm.kpiValues[kpi.id] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEvalForm(prev => ({
                          ...prev,
                          kpiValues: { ...prev.kpiValues, [kpi.id]: val }
                        }));
                      }}
                      className="font-bold"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SECCIÓN 3: OBSERVACIONES TÁCTICO-CIENTÍFICAS */}
        <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 shadow-sm space-y-4">
          <label className="block text-sm font-black uppercase tracking-wider text-gray-900 dark:text-white">
            3. Observaciones y Notas Táctico-Científicas
          </label>
          <textarea
            rows={4}
            placeholder="Añade notas del preparador físico, hábitos de recuperación o metas tácticas..."
            value={evalForm.observaciones}
            onChange={(e) => setEvalForm(prev => ({ ...prev, observaciones: e.target.value }))}
            className="w-full p-4 rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#18181b] text-gray-900 dark:text-white text-xs leading-relaxed"
          />
        </div>

        {/* BOTONES DE ACCIÓN */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-4 pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => navigate(basePath)}
            className="w-full sm:w-auto h-12 rounded-2xl font-black uppercase tracking-wider text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto bg-emerald-500 hover:bg-emerald-600 text-white font-black italic uppercase text-xs rounded-2xl h-12 px-8 shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-2"
          >
            <Save size={18} /> {saving ? "Guardando..." : "Guardar Evaluación en Performance Lab"}
          </Button>
        </div>
      </form>
    </div>
  );
}
