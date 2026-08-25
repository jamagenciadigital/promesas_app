import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Activity, Users, Plus, Search, Filter, Scale, 
  TrendingUp, Zap, Heart, User, Eye, FileText, BadgeCheck, Trophy, BarChart2, CheckCircle2
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';

interface Team {
  id: string;
  nombre: string;
  codigo: string;
}

interface AthleteRosterItem {
  id: string;
  nombre_completo: string;
  apellidos: string;
  equipo_id: string;
  foto_url?: string;
  equipo_nombre?: string;
  latestEval?: {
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
  };
}

export default function PerformanceLab() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('todos');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roster, setRoster] = useState<AthleteRosterItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Determine Base Path for navigation
  const basePath = useMemo(() => {
    if (location.pathname.startsWith('/coach')) return '/coach/performance-lab';
    if (location.pathname.startsWith('/sports-dir')) return '/sports-dir/performance-lab';
    return '/club/performance-lab';
  }, [location.pathname]);

  useEffect(() => {
    if (profile?.club_id) {
      loadPerformanceDashboard();
    }
  }, [profile?.club_id, profile?.id, profile?.rol]);

  async function loadPerformanceDashboard() {
    try {
      setLoading(true);
      if (!profile?.club_id) return;

      // 1. Fetch Teams (Filtered for Coach or Club Admin)
      let teamIds: string[] = [];
      if (profile.rol === 'entrenador') {
        const { data: assignments } = await supabase
          .from('equipo_entrenadores')
          .select('equipo_id')
          .eq('entrenador_id', profile.id);
        
        teamIds = (assignments || []).map(a => a.equipo_id);
      }

      let teamQuery = supabase
        .from('equipos')
        .select('id, nombre, codigo')
        .eq('club_id', profile.club_id)
        .order('nombre');

      if (profile.rol === 'entrenador' && teamIds.length > 0) {
        teamQuery = teamQuery.in('id', teamIds);
      }

      const { data: teamData } = await teamQuery;
      const loadedTeams = teamData || [];
      setTeams(loadedTeams);

      const validTeamIds = loadedTeams.map(t => t.id);
      if (validTeamIds.length === 0) {
        setRoster([]);
        setLoading(false);
        return;
      }

      // 2. Fetch Athletes in assigned teams
      const { data: athData, error: athErr } = await supabase
        .from('deportistas')
        .select('id, nombre_completo, apellidos, equipo_id, foto_url, equipo:equipos(nombre)')
        .or(
          validTeamIds
            .map(id => `equipo_id.eq.${id},equipo_id_2.eq.${id},equipo_id_3.eq.${id}`)
            .join(',')
        )
        .order('apellidos');

      if (athErr) throw athErr;

      const athletesList = athData || [];
      const athleteIds = athletesList.map(a => a.id);

      // 3. Fetch latest evaluations for these athletes
      let evalsByAthlete: Record<string, any> = {};
      if (athleteIds.length > 0) {
        const { data: evalsData } = await supabase
          .from('performance_evaluaciones')
          .select(`
            *,
            evaluador:perfiles(nombre, apellidos)
          `)
          .in('deportista_id', athleteIds)
          .order('fecha', { ascending: false });

        (evalsData || []).forEach(ev => {
          if (!evalsByAthlete[ev.deportista_id]) {
            evalsByAthlete[ev.deportista_id] = ev;
          }
        });
      }

      // 4. Merge Roster Items
      const enrichedRoster: AthleteRosterItem[] = athletesList.map((a: any) => ({
        id: a.id,
        nombre_completo: a.nombre_completo,
        apellidos: a.apellidos,
        equipo_id: a.equipo_id,
        foto_url: a.foto_url,
        equipo_nombre: a.equipo?.nombre || 'General',
        latestEval: evalsByAthlete[a.id] || null
      }));

      setRoster(enrichedRoster);

    } catch (err: any) {
      console.error("Error loading Performance Lab dashboard:", err);
    } finally {
      setLoading(false);
    }
  }

  // Filter Roster
  const filteredRoster = useMemo(() => {
    return roster.filter(a => {
      const matchesTeam = selectedTeamFilter === 'todos' || a.equipo_id === selectedTeamFilter;
      const fullText = `${a.nombre_completo} ${a.apellidos}`.toLowerCase();
      const matchesQuery = fullText.includes(searchQuery.toLowerCase());
      return matchesTeam && matchesQuery;
    });
  }, [roster, selectedTeamFilter, searchQuery]);

  // Overall General Metrics Calculations
  const stats = useMemo(() => {
    const totalAthletes = roster.length;
    const evaluatedAthletes = roster.filter(a => a.latestEval !== null).length;
    const coveragePercentage = totalAthletes > 0 ? Math.round((evaluatedAthletes / totalAthletes) * 100) : 0;
    
    const imcList = roster.map(a => a.latestEval?.imc).filter(Boolean) as number[];
    const avgIMC = imcList.length > 0 ? (imcList.reduce((acc, v) => acc + v, 0) / imcList.length).toFixed(1) : '--';

    const cmjList = roster.map(a => a.latestEval?.salto_cmj).filter(Boolean) as number[];
    const avgCMJ = cmjList.length > 0 ? (cmjList.reduce((acc, v) => acc + v, 0) / cmjList.length).toFixed(1) : '--';

    const fcList = roster.map(a => a.latestEval?.fc_basal).filter(Boolean) as number[];
    const avgFC = fcList.length > 0 ? Math.round(fcList.reduce((acc, v) => acc + v, 0) / fcList.length) : '--';

    return { totalAthletes, evaluatedAthletes, coveragePercentage, avgIMC, avgCMJ, avgFC };
  }, [roster]);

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
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in">
      {/* ENCABEZADO PRINCIPAL */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-4 bg-emerald-500/10 text-emerald-500 rounded-2xl">
            <Activity className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase italic tracking-tighter leading-none">
              Performance Lab
            </h1>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
              Métricas Generales de Evaluaciones Bio-Científicas del Plantel
            </p>
          </div>
        </div>

        {/* Indicadores Resumen Rápidos */}
        <div className="flex items-center gap-4 bg-gray-50 dark:bg-white/5 p-4 rounded-3xl border border-gray-100 dark:border-white/5">
          <div className="text-center px-3 border-r border-gray-200 dark:border-white/10">
            <p className="text-2xl font-black text-emerald-500 font-mono italic leading-none">{stats.evaluatedAthletes} / {stats.totalAthletes}</p>
            <span className="text-[8px] font-black uppercase tracking-widest text-gray-400">Evaluados ({stats.coveragePercentage}%)</span>
          </div>
          <div className="text-center px-3 border-r border-gray-200 dark:border-white/10">
            <p className="text-2xl font-black text-gray-900 dark:text-white font-mono italic leading-none">{stats.avgIMC}</p>
            <span className="text-[8px] font-black uppercase tracking-widest text-gray-400">Prom. IMC</span>
          </div>
          <div className="text-center px-3">
            <p className="text-2xl font-black text-amber-500 font-mono italic leading-none">{stats.avgCMJ} cm</p>
            <span className="text-[8px] font-black uppercase tracking-widest text-gray-400">Prom. Salto</span>
          </div>
        </div>
      </div>

      {/* TARJETAS DE MÉTRICAS GENERALES SOBRE LAS EVALUACIONES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white dark:bg-[#18181b] p-6 rounded-[28px] border border-gray-100 dark:border-white/5 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-emerald-500">
            <CheckCircle2 size={24} />
            <Badge className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-500 text-[9px] font-black uppercase italic">
              {stats.coveragePercentage}% Cobertura
            </Badge>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Deportistas Evaluados</p>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white italic tracking-tight font-mono">
              {stats.evaluatedAthletes} <span className="text-xs font-normal text-gray-400">/ {stats.totalAthletes} atletas</span>
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181b] p-6 rounded-[28px] border border-gray-100 dark:border-white/5 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-blue-500">
            <Scale size={24} />
            <Badge className="bg-blue-50 dark:bg-blue-950/40 text-blue-500 text-[9px] font-black uppercase italic">
              Antropometría
            </Badge>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">IMC Promedio Plantel</p>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white italic tracking-tight font-mono">
              {stats.avgIMC} <span className="text-xs font-normal text-gray-400">kg/m²</span>
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181b] p-6 rounded-[28px] border border-gray-100 dark:border-white/5 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-amber-500">
            <Zap size={24} />
            <Badge className="bg-amber-50 dark:bg-amber-950/40 text-amber-500 text-[9px] font-black uppercase italic">
              Potencia
            </Badge>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">Salto Explosivo CMJ Prom.</p>
            <h3 className="text-2xl font-black text-amber-500 italic tracking-tight font-mono">
              {stats.avgCMJ} <span className="text-xs font-normal text-gray-400">cm</span>
            </h3>
          </div>
        </div>

        <div className="bg-white dark:bg-[#18181b] p-6 rounded-[28px] border border-gray-100 dark:border-white/5 shadow-sm space-y-3">
          <div className="flex items-center justify-between text-rose-500">
            <Heart size={24} />
            <Badge className="bg-rose-50 dark:bg-rose-950/40 text-rose-500 text-[9px] font-black uppercase italic">
              Fisiología
            </Badge>
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400">FC Basal Prom. Reposo</p>
            <h3 className="text-2xl font-black text-rose-500 italic tracking-tight font-mono">
              {stats.avgFC} <span className="text-xs font-normal text-gray-400">bpm</span>
            </h3>
          </div>
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTRADO POR EQUIPO */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-[#18181b] p-6 rounded-[32px] border border-gray-100 dark:border-white/5 shadow-sm">
        {/* Buscador por Nombre */}
        <div className="relative w-full sm:w-80">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Buscar deportista..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-11 rounded-2xl h-11 border-gray-200 dark:border-white/10 text-xs font-bold"
          />
        </div>

        {/* Filtro Botones por Equipo */}
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedTeamFilter('todos')}
            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${
              selectedTeamFilter === 'todos'
                ? 'bg-gray-900 text-white dark:bg-white dark:text-black shadow-md'
                : 'bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400 hover:bg-gray-200'
            }`}
          >
            Todos ({roster.length})
          </button>
          {teams.map(team => (
            <button
              key={team.id}
              onClick={() => setSelectedTeamFilter(team.id)}
              className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                selectedTeamFilter === team.id
                  ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                  : 'bg-gray-100 text-gray-600 dark:bg-white/5 dark:text-gray-400 hover:bg-gray-200'
              }`}
            >
              {team.nombre}
            </button>
          ))}
        </div>
      </div>

      {/* LISTADO DE DEPORTISTAS DEL PLANTEL */}
      <div className="bg-white dark:bg-[#18181b] p-8 rounded-[36px] border border-gray-100 dark:border-white/5 space-y-6 shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-white/5 pb-4">
          <div>
            <h3 className="text-xl font-black uppercase italic tracking-tight text-gray-900 dark:text-white">
              Plantel de Deportistas ({filteredRoster.length})
            </h3>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Haz clic en "Ver Histórico" para la página de métricas trimestrales o "Evaluar" para un nuevo registro
            </p>
          </div>
        </div>

        {filteredRoster.length === 0 ? (
          <div className="p-12 text-center bg-gray-50 dark:bg-white/5 rounded-3xl border border-dashed border-gray-200 dark:border-white/10 space-y-3">
            <Users className="w-12 h-12 text-gray-300 mx-auto" />
            <h4 className="text-sm font-bold text-gray-900 dark:text-white uppercase italic">No se encontraron deportistas</h4>
            <p className="text-xs text-gray-500 max-w-md mx-auto">
              Intenta cambiar el filtro de equipo o realiza una búsqueda diferente.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-100 dark:border-white/5 text-[9px] font-black uppercase tracking-widest text-gray-400">
                  <th className="py-3 px-4">Deportista</th>
                  <th className="py-3 px-4">Equipo</th>
                  <th className="py-3 px-4">IMC (kg/m²)</th>
                  <th className="py-3 px-4">Antropometría</th>
                  <th className="py-3 px-4">Potencia (Salto)</th>
                  <th className="py-3 px-4">FC Basal</th>
                  <th className="py-3 px-4">Último Control</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/5 font-medium">
                {filteredRoster.map((athlete) => {
                  const ev = athlete.latestEval;

                  return (
                    <tr key={athlete.id} className="hover:bg-gray-50 dark:hover:bg-white/5 transition-colors">
                      {/* Deportista */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-gray-100 dark:bg-white/10 flex items-center justify-center overflow-hidden shrink-0 border border-gray-200 dark:border-white/10">
                            {athlete.foto_url ? (
                              <img src={athlete.foto_url} alt={athlete.nombre_completo} className="w-full h-full object-cover" />
                            ) : (
                              <User size={18} className="text-gray-400" />
                            )}
                          </div>
                          <div>
                            <p className="font-black text-gray-900 dark:text-white italic text-sm">
                              {athlete.apellidos}, {athlete.nombre_completo}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Equipo */}
                      <td className="py-4 px-4">
                        <Badge variant="default" className="text-[8px] font-black uppercase italic bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300">
                          {athlete.equipo_nombre}
                        </Badge>
                      </td>

                      {/* IMC */}
                      <td className="py-4 px-4 font-black">
                        {ev?.imc ? (
                          <div className="flex flex-col items-start gap-1">
                            <span className="font-mono text-sm">{ev.imc.toFixed(2)}</span>
                            <Badge variant="default" className={`text-[7px] uppercase py-0.5 ${getIMCCategory(ev.imc).color}`}>
                              {getIMCCategory(ev.imc).text}
                            </Badge>
                          </div>
                        ) : (
                          <span className="text-gray-400 italic">Sin evaluar</span>
                        )}
                      </td>

                      {/* Antropometría */}
                      <td className="py-4 px-4 text-gray-600 dark:text-gray-400">
                        {ev?.peso || ev?.altura ? (
                          <span>{ev.peso ? `${ev.peso} kg` : '--'} / {ev.altura ? `${ev.altura} m` : '--'}</span>
                        ) : (
                          <span className="text-gray-400 italic">--</span>
                        )}
                      </td>

                      {/* Potencia */}
                      <td className="py-4 px-4 font-bold text-amber-500">
                        {ev?.salto_cmj ? `${ev.salto_cmj} cm (CMJ)` : ev?.salto_sj ? `${ev.salto_sj} cm (SJ)` : '--'}
                      </td>

                      {/* FC Basal */}
                      <td className="py-4 px-4 font-bold text-rose-500">
                        {ev?.fc_basal ? `${ev.fc_basal} bpm` : '--'}
                      </td>

                      {/* Último Control */}
                      <td className="py-4 px-4 text-gray-400 font-bold">
                        {ev?.fecha || 'Nunca'}
                      </td>

                      {/* Acciones */}
                      <td className="py-4 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            onClick={() => navigate(`${basePath}/new-evaluation/${athlete.id}`)}
                            className="bg-emerald-500 hover:bg-emerald-600 text-white font-black italic uppercase text-[10px] rounded-xl h-9 px-4 shadow-sm flex items-center gap-1.5"
                          >
                            <Plus size={14} /> Evaluar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`${basePath}/history/${athlete.id}`)}
                            className="h-9 px-3 text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white text-[10px] font-black uppercase italic flex items-center gap-1"
                          >
                            <Eye size={14} /> Ver Histórico
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
