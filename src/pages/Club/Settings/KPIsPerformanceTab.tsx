import React, { useState, useEffect } from 'react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { 
  Activity, Plus, Trash2, Edit2, CheckCircle2, 
  XCircle, Sliders, Shield, Info, Dumbbell, Brain, Target, Heart, Zap
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { Modal } from '../../../components/ui/Modal';

interface CustomKPI {
  id: string;
  club_id: string;
  nombre: string;
  categoria: 'tecnica' | 'tactica' | 'psicologia' | 'fisica';
  disciplina: string;
  tipo_evaluacion: string;
  unidad: string | null;
  descripcion: string | null;
  activo: boolean;
  created_at: string;
}

const CATEGORIES = [
  { id: 'tecnica', label: 'Técnica', icon: Target, color: 'text-blue-500 bg-blue-50 dark:bg-blue-950/40' },
  { id: 'tactica', label: 'Táctica', icon: Sliders, color: 'text-purple-500 bg-purple-50 dark:bg-purple-950/40' },
  { id: 'psicologia', label: 'Psicología', icon: Brain, color: 'text-amber-500 bg-amber-50 dark:bg-amber-950/40' },
  { id: 'fisica', label: 'Física / Condición', icon: Dumbbell, color: 'text-emerald-500 bg-emerald-50 dark:bg-emerald-950/40' },
];

const EVAL_TYPES = [
  { id: 'escala_1_10', label: 'Escala 1 al 10' },
  { id: 'porcentaje', label: 'Porcentaje (%)' },
  { id: 'numero', label: 'Número / Conteo' },
  { id: 'texto', label: 'Observación Criterio' },
];

export default function KPIsPerformanceTab() {
  const { profile } = useAuth();
  const [isModuleEnabled, setIsModuleEnabled] = useState(false);
  const [clubDiscipline, setClubDiscipline] = useState<string>('General');
  const [kpis, setKpis] = useState<CustomKPI[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingKpi, setEditingKpi] = useState<CustomKPI | null>(null);
  const [formData, setFormData] = useState({
    nombre: '',
    categoria: 'tecnica' as 'tecnica' | 'tactica' | 'psicologia' | 'fisica',
    disciplina: 'General',
    tipo_evaluacion: 'escala_1_10',
    unidad: '',
    descripcion: '',
    activo: true
  });

  useEffect(() => {
    if (profile?.club_id) {
      loadModuleAndKpis();
    }
  }, [profile?.club_id]);

  async function loadModuleAndKpis() {
    try {
      setLoading(true);
      if (!profile?.club_id) return;

      // 1. Fetch club custom modules and associated discipline (deporte)
      const { data: clubData } = await supabase
        .from('clubes')
        .select(`
          modulos_personalizados, 
          plan_id, 
          deporte_id,
          deportes(nombre),
          planes_suscripcion(modulos_activos)
        `)
        .eq('id', profile.club_id)
        .single();

      let activeMods: string[] = [];
      if (clubData?.modulos_personalizados && clubData.modulos_personalizados.length > 0) {
        activeMods = clubData.modulos_personalizados;
      } else if (clubData?.planes_suscripcion) {
        const plan = Array.isArray(clubData.planes_suscripcion) ? clubData.planes_suscripcion[0] : clubData.planes_suscripcion;
        activeMods = plan?.modulos_activos || [];
      }

      setIsModuleEnabled(activeMods.includes('performance_lab'));

      const discName = (clubData?.deportes as any)?.nombre || 'General';
      setClubDiscipline(discName);

      // 2. Fetch KPIs for this club
      const { data: kpiData, error: kpiError } = await supabase
        .from('performance_kpis')
        .select('*')
        .eq('club_id', profile.club_id)
        .order('created_at', { ascending: false });

      if (kpiError) throw kpiError;
      setKpis(kpiData || []);

    } catch (err: any) {
      console.error("Error loading performance config:", err);
      setToast({ message: "Error al cargar la configuración de Performance Lab", type: "error" });
    } finally {
      setLoading(false);
    }
  }

  function handleOpenCreateModal() {
    setEditingKpi(null);
    setFormData({
      nombre: '',
      categoria: 'tecnica',
      disciplina: clubDiscipline,
      tipo_evaluacion: 'escala_1_10',
      unidad: '',
      descripcion: '',
      activo: true
    });
    setIsModalOpen(true);
  }

  function handleOpenEditModal(kpi: CustomKPI) {
    setEditingKpi(kpi);
    setFormData({
      nombre: kpi.nombre,
      categoria: kpi.categoria,
      disciplina: kpi.disciplina || 'Fútbol',
      tipo_evaluacion: kpi.tipo_evaluacion || 'escala_1_10',
      unidad: kpi.unidad || '',
      descripcion: kpi.descripcion || '',
      activo: kpi.activo
    });
    setIsModalOpen(true);
  }

  async function handleSaveKpi(e: React.FormEvent) {
    e.preventDefault();
    if (!formData.nombre.trim() || !profile?.club_id) return;

    try {
      setSaving(true);
      const payload = {
        club_id: profile.club_id,
        nombre: formData.nombre.trim(),
        categoria: formData.categoria,
        disciplina: formData.disciplina.trim(),
        tipo_evaluacion: formData.tipo_evaluacion,
        unidad: formData.unidad.trim() || null,
        descripcion: formData.descripcion.trim() || null,
        activo: formData.activo
      };

      if (editingKpi) {
        const { error } = await supabase
          .from('performance_kpis')
          .update(payload)
          .eq('id', editingKpi.id);
        if (error) throw error;
        setToast({ message: "KPI Deportivo actualizado correctamente", type: "success" });
      } else {
        const { error } = await supabase
          .from('performance_kpis')
          .insert([payload]);
        if (error) throw error;
        setToast({ message: "Nuevo KPI Deportivo creado correctamente", type: "success" });
      }

      setIsModalOpen(false);
      loadModuleAndKpis();
    } catch (err: any) {
      console.error("Error saving KPI:", err);
      setToast({ message: err.message || "Error al guardar KPI", type: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteKpi(id: string) {
    if (!confirm("¿Estás seguro de eliminar este KPI Deportivo?")) return;
    try {
      const { error } = await supabase
        .from('performance_kpis')
        .delete()
        .eq('id', id);
      if (error) throw error;

      setToast({ message: "KPI Deportivo eliminado", type: "success" });
      loadModuleAndKpis();
    } catch (err: any) {
      console.error("Error deleting KPI:", err);
      setToast({ message: "Error al eliminar KPI", type: "error" });
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-8 animate-in fade-in">
      {/* Mensaje Toast */}
      {toast && (
        <div className={`p-4 rounded-2xl text-xs font-bold flex items-center justify-between shadow-lg ${
          toast.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
        }`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-4 opacity-80 hover:opacity-100">✕</button>
        </div>
      )}

      {/* ENCABEZADO Y ACTIVACIÓN DEL MÓDULO */}
      <div className="bg-gradient-to-br from-gray-900 via-gray-900 to-emerald-950 text-white p-8 rounded-[36px] border border-white/10 shadow-2xl relative overflow-hidden">
        <div className="absolute right-0 top-0 opacity-10 translate-x-10 -translate-y-10 pointer-events-none">
          <Activity size={260} />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-2xl backdrop-blur-md">
                <Activity className="w-8 h-8" />
              </div>
              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase text-[10px] tracking-widest font-black">
                Módulo Deportivo Avanzado
              </Badge>
            </div>
            <h2 className="text-3xl font-black italic uppercase tracking-tighter">
              Performance Lab & KPIs
            </h2>
            <p className="text-xs text-gray-300 leading-relaxed">
              Gestiona las variables e KPIs Deportivos personalizados de tu club y consulta los Bio-Parámetros científicos universales. *(La activación/desactivación del módulo la gestiona el SuperAdmin)*.
            </p>
          </div>

          {/* INDICADOR DE ESTADO DEL MÓDULO (GESTIONADO POR SUPERADMIN) */}
          <div className="flex flex-col items-start md:items-end gap-2 bg-white/5 p-5 rounded-3xl border border-white/10 backdrop-blur-md w-full md:w-auto">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">
              Estado Asignado por SuperAdmin
            </span>
            <div className="flex items-center gap-2">
              <Badge className={`px-4 py-1.5 rounded-full text-xs font-black uppercase italic ${
                isModuleEnabled 
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' 
                  : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              }`}>
                {isModuleEnabled ? 'Activo (ON)' : 'Inactivo (OFF)'}
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* GUÍA INFORMATIVA: BIO-PARÁMETROS INAMOVIBLES */}
      <div className="bg-white dark:bg-[#18181b] p-8 rounded-[32px] border border-gray-100 dark:border-white/5 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-2xl">
              <Info size={22} />
            </div>
            <div>
              <h3 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
                Bio-Parámetros Científicos Universales
              </h3>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                Línea base comparativa inamovible para análisis de Big Data Deportivo
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Antropometría */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase italic text-gray-900 dark:text-white">Antropometría</span>
              <Badge variant="default" className="text-[8px] uppercase bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">Biotipo</Badge>
            </div>
            <p className="text-[10px] text-gray-500 font-medium">Control de crecimiento y desarrollo estructural.</p>
            <ul className="text-xs font-bold text-gray-700 dark:text-gray-300 space-y-1">
              <li className="flex items-center gap-2">• Peso (kg)</li>
              <li className="flex items-center gap-2">• Altura (m)</li>
              <li className="flex items-center gap-2">• Envergadura (cm)</li>
            </ul>
          </div>

          {/* Composición Corporal & IMC */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase italic text-gray-900 dark:text-white">Composición & IMC</span>
              <Badge variant="default" className="text-[8px] uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">Auto-IMC</Badge>
            </div>
            <p className="text-[10px] text-gray-500 font-medium">Cálculo automático de IMC = Peso / Altura².</p>
            <ul className="text-xs font-bold text-gray-700 dark:text-gray-300 space-y-1">
              <li className="flex items-center gap-2">• % Grasa Corporal</li>
              <li className="flex items-center gap-2">• % Masa Muscular</li>
              <li className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-black">• IMC (Automático)</li>
            </ul>
          </div>

          {/* Potencia Explosiva */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase italic text-gray-900 dark:text-white">Potencia Explosiva</span>
              <Badge variant="default" className="text-[8px] uppercase bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">Tren Inferior</Badge>
            </div>
            <p className="text-[10px] text-gray-500 font-medium">Medición de salto vertical y fuerza reactiva.</p>
            <ul className="text-xs font-bold text-gray-700 dark:text-gray-300 space-y-1">
              <li className="flex items-center gap-2">• Salto SJ (Squat Jump)</li>
              <li className="flex items-center gap-2">• Salto CMJ (Countermovement)</li>
            </ul>
          </div>

          {/* Fisiología */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase italic text-gray-900 dark:text-white">Fisiología</span>
              <Badge variant="default" className="text-[8px] uppercase bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">Estrés / Recup.</Badge>
            </div>
            <p className="text-[10px] text-gray-500 font-medium">Evaluación de descanso y variabilidad cardíaca.</p>
            <ul className="text-xs font-bold text-gray-700 dark:text-gray-300 space-y-1">
              <li className="flex items-center gap-2">• FC Basal (bpm)</li>
            </ul>
          </div>
        </div>
      </div>

      {/* GESTIÓN DE KPIS DEPORTIVOS PERSONALIZADOS */}
      <div className="bg-white dark:bg-[#18181b] p-8 rounded-[32px] border border-gray-100 dark:border-white/5 space-y-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-white/5 pb-4">
          <div>
            <h3 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
              KPIs Deportivos del Club
            </h3>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Variables de evaluación técnica, táctica y psicológica por disciplina
            </p>
          </div>
          <Button
            onClick={handleOpenCreateModal}
            className="bg-emerald-500 hover:bg-emerald-600 text-white font-black italic uppercase text-xs rounded-2xl h-11 px-6 shadow-lg shadow-emerald-500/20 flex items-center gap-2"
          >
            <Plus size={16} /> Crear KPI Deportivo
          </Button>
        </div>

        {kpis.length === 0 ? (
          <div className="p-12 text-center bg-gray-50 dark:bg-white/5 rounded-3xl border border-dashed border-gray-200 dark:border-white/10 space-y-3">
            <Target className="w-12 h-12 text-gray-300 mx-auto" />
            <h4 className="text-sm font-bold text-gray-900 dark:text-white uppercase italic">No hay KPIs creados aún</h4>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              Crea KPIs personalizados como "Control de Balón", "Visión de Juego", "Resiliencia Mental" o "Precisión de Pase" adaptados a las disciplinas de tu club.
            </p>
            <Button
              onClick={handleOpenCreateModal}
              variant="outline"
              className="mt-2 text-xs font-black uppercase italic"
            >
              + Agregar Primer KPI
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpis.map((kpi) => {
              const catObj = CATEGORIES.find(c => c.id === kpi.categoria) || CATEGORIES[0];
              const Icon = catObj.icon;

              return (
                <div 
                  key={kpi.id} 
                  className={`p-5 rounded-2xl border transition-all flex flex-col justify-between space-y-4 ${
                    kpi.activo 
                      ? 'bg-white dark:bg-[#202127] border-gray-100 dark:border-white/5 hover:border-emerald-500/50 shadow-sm' 
                      : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/5 opacity-60'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`p-2.5 rounded-xl ${catObj.color}`}>
                          <Icon size={16} />
                        </div>
                        <div>
                          <Badge variant="default" className="text-[8px] font-black uppercase italic py-0.5">
                            {catObj.label}
                          </Badge>
                          <h4 className="text-base font-black text-gray-900 dark:text-white uppercase italic tracking-tight mt-0.5 line-clamp-1">
                            {kpi.nombre}
                          </h4>
                        </div>
                      </div>
                      <Badge variant="default" className={kpi.activo ? 'bg-emerald-500/10 text-emerald-500' : 'bg-gray-200 text-gray-500'}>
                        {kpi.activo ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </div>

                    {kpi.descripcion && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 italic">
                        "{kpi.descripcion}"
                      </p>
                    )}

                    <div className="flex items-center gap-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                      <span>Disciplina: <strong className="text-gray-700 dark:text-gray-300">{kpi.disciplina}</strong></span>
                      <span>•</span>
                      <span>Tipo: <strong className="text-gray-700 dark:text-gray-300">{EVAL_TYPES.find(t => t.id === kpi.tipo_evaluacion)?.label}</strong></span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-100 dark:border-white/5 flex items-center justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleOpenEditModal(kpi)}
                      className="h-8 w-8 p-0 text-gray-400 hover:text-gray-900 dark:hover:text-white"
                    >
                      <Edit2 size={14} />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteKpi(kpi.id)}
                      className="h-8 w-8 p-0 text-rose-400 hover:text-rose-600"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL CREAR / EDITAR KPI */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={editingKpi ? "Editar KPI Deportivo" : "Crear KPI Deportivo"}
        >
          <form onSubmit={handleSaveKpi} className="space-y-5">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                Nombre del KPI *
              </label>
              <Input
                required
                placeholder="Ej: Control Orientado, Visión Táctica, Salto Explosivo"
                value={formData.nombre}
                onChange={(e) => setFormData(prev => ({ ...prev, nombre: e.target.value }))}
                className="font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                  Categoría *
                </label>
                <select
                  value={formData.categoria}
                  onChange={(e) => setFormData(prev => ({ ...prev, categoria: e.target.value as any }))}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#18181b] text-gray-900 dark:text-white text-xs font-bold"
                >
                  {CATEGORIES.map(c => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                  Disciplina / Deporte del Club
                </label>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Ej: Fútbol, Baloncesto, Voleibol"
                    value={formData.disciplina}
                    onChange={(e) => setFormData(prev => ({ ...prev, disciplina: e.target.value }))}
                    className="font-bold"
                  />
                </div>
                <p className="text-[9px] text-gray-400 mt-1">
                  Asociado al deporte principal de tu club (<strong>{clubDiscipline}</strong>)
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                  Tipo de Evaluación
                </label>
                <select
                  value={formData.tipo_evaluacion}
                  onChange={(e) => setFormData(prev => ({ ...prev, tipo_evaluacion: e.target.value }))}
                  className="w-full h-11 px-4 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#18181b] text-gray-900 dark:text-white text-xs font-bold"
                >
                  {EVAL_TYPES.map(t => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                  Unidad de Medida (Opcional)
                </label>
                <Input
                  placeholder="Ej: pts, seg, %, reps"
                  value={formData.unidad}
                  onChange={(e) => setFormData(prev => ({ ...prev, unidad: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-300 mb-1">
                Descripción / Criterio de Evaluación
              </label>
              <textarea
                rows={3}
                placeholder="Describe los criterios para calificar este KPI..."
                value={formData.descripcion}
                onChange={(e) => setFormData(prev => ({ ...prev, descripcion: e.target.value }))}
                className="w-full p-3 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#18181b] text-gray-900 dark:text-white text-xs"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <input
                type="checkbox"
                id="kpi-activo"
                checked={formData.activo}
                onChange={(e) => setFormData(prev => ({ ...prev, activo: e.target.checked }))}
                className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <label htmlFor="kpi-activo" className="text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                KPI Activo para Evaluaciones
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-white/5">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsModalOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-emerald-500 hover:bg-emerald-600 text-white font-black italic uppercase text-xs rounded-xl px-6"
              >
                {saving ? "Guardando..." : editingKpi ? "Actualizar KPI" : "Crear KPI"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
