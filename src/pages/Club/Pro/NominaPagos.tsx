import React, { useState, useEffect } from 'react';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../../context/AuthContext';
import { 
  Wallet, ShoppingBag, Users, DollarSign, Plus, Search, 
  Filter, Calendar, FileText, CheckCircle2, Clock, AlertCircle, 
  Upload, X, Building, TrendingDown, TrendingUp, Eye, Check, Trash2, ArrowUpRight,
  Receipt, Landmark, Tag, Printer
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Modal } from '../../../components/ui/Modal';
import { Badge } from '../../../components/ui/Badge';
import { cn } from '../../../lib/utils';
import { formatCurrency } from '../../../utils/formatUtils';
import OfficialReceiptModal, { ReceiptData } from '../../../components/Financial/OfficialReceiptModal';

export default function NominaPagos() {
  const { profile, activeClubId } = useAuth();
  const targetClubId = activeClubId || profile?.club_id;

  const [activeTab, setActiveTab] = useState<'ingresos' | 'nomina' | 'compras' | 'balance'>('ingresos');
  const [loading, setLoading] = useState(true);

  // Club details for invoice header
  const [clubInfo, setClubInfo] = useState<any>(null);

  // Data states
  const [staffList, setStaffList] = useState<any[]>([]);
  const [payrollRecords, setPayrollRecords] = useState<any[]>([]);
  const [purchaseRecords, setPurchaseRecords] = useState<any[]>([]);
  const [approvedCarteraIncome, setApprovedCarteraIncome] = useState<any[]>([]);
  const [manualIncomeRecords, setManualIncomeRecords] = useState<any[]>([]);

  // Receipt Modal State
  const [receiptModalData, setReceiptModalData] = useState<ReceiptData | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);

  // Modals
  const [showPayrollModal, setShowPayrollModal] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showIncomeModal, setShowIncomeModal] = useState(false);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [selectedRecordForVoucher, setSelectedRecordForVoucher] = useState<{ type: 'nomina' | 'compra'; item: any } | null>(null);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  // Income Form State (Manual Custom Income)
  const [incomeForm, setIncomeForm] = useState({
    titulo: '',
    categoria: 'Patrocinio',
    monto: 0,
    fecha: new Date().toISOString().split('T')[0],
    notas: ''
  });

  // Payroll Form State
  const [payrollForm, setPayrollForm] = useState({
    usuario_id: '',
    nombre_personal: '',
    cargo: 'Entrenador',
    salario_base: 0,
    bonificaciones: 0,
    deducciones: 0,
    periodo: selectedPeriod,
    notas: ''
  });

  // Purchase Form State
  const [purchaseForm, setPurchaseForm] = useState({
    proveedor_nombre: '',
    nit_rut: '',
    categoria: 'Equipamiento',
    titulo_compra: '',
    monto: 0,
    fecha_vencimiento: new Date().toISOString().split('T')[0],
    notas: ''
  });

  const [uploadingVoucher, setUploadingVoucher] = useState(false);

  useEffect(() => {
    if (targetClubId) {
      loadAllData();
    }
  }, [targetClubId, selectedPeriod]);

  async function loadAllData() {
    setLoading(true);
    try {
      await Promise.all([
        fetchClubDetails(),
        fetchStaffList(),
        fetchPayrollRecords(),
        fetchPurchaseRecords(),
        fetchApprovedCarteraIncome(),
        fetchManualIncomeRecords()
      ]);
    } catch (err) {
      console.error("Error loading financial data:", err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchClubDetails() {
    if (!targetClubId) return;
    const { data } = await supabase
      .from('clubes')
      .select('id, nombre, nit, telefono, direccion, ciudad, logo_url, pago_instrucciones')
      .eq('id', targetClubId)
      .single();

    setClubInfo(data);
  }

  async function fetchStaffList() {
    if (!targetClubId) return;
    const { data } = await supabase
      .from('perfiles')
      .select('id, nombre, apellidos, rol, email, foto_url')
      .eq('club_id', targetClubId)
      .in('rol', ['entrenador', 'admin_equipo', 'direccion_deportiva', 'cartera']);

    setStaffList(data || []);
  }

  async function fetchPayrollRecords() {
    if (!targetClubId) return;
    const { data } = await supabase
      .from('nomina_registros')
      .select('*')
      .eq('club_id', targetClubId)
      .eq('periodo', selectedPeriod)
      .order('created_at', { ascending: false });

    setPayrollRecords(data || []);
  }

  async function fetchPurchaseRecords() {
    if (!targetClubId) return;
    const { data } = await supabase
      .from('compras_proveedores')
      .select('*')
      .eq('club_id', targetClubId)
      .order('created_at', { ascending: false });

    setPurchaseRecords(data || []);
  }

  async function fetchApprovedCarteraIncome() {
    if (!targetClubId) return;
    const { data } = await supabase
      .from('cartera')
      .select(`
        id, club_id, deportista_id, titulo, monto, estado, fecha_pago, created_at, comprobante_url,
        deportistas:deportista_id (nombre_completo, apellidos, numero_documento, celular_deportista, tutor_nombre, tutor_apellidos, tutor_numero_documento, tutor_celular, direccion)
      `)
      .eq('club_id', targetClubId)
      .eq('estado', 'pagado')
      .order('fecha_pago', { ascending: false });

    setApprovedCarteraIncome(data || []);
  }

  async function fetchManualIncomeRecords() {
    if (!targetClubId) return;
    const { data } = await supabase
      .from('club_ingresos_manuales')
      .select('*')
      .eq('club_id', targetClubId)
      .order('fecha', { ascending: false });

    setManualIncomeRecords(data || []);
  }

  // Generate Receipt Data for Modal
  function openReceiptModal(type: 'ingreso' | 'nomina' | 'compra', item: any) {
    const clubNombre = clubInfo?.nombre || 'Club Deportivo';
    const clubNit = clubInfo?.nit || '900.123.456-1';
    const clubTelefono = clubInfo?.telefono || '+57 300 000 0000';
    const clubDireccion = clubInfo?.direccion || 'Sede Club';
    const clubCiudad = clubInfo?.ciudad || 'Colombia';
    const clubLogoUrl = clubInfo?.logo_url;
    const clubPaymentNotes = clubInfo?.pago_instrucciones;

    let receipt: ReceiptData;

    if (type === 'ingreso') {
      const isCartera = item.origen === 'cartera';
      const dep = item.deportistas;

      let recipientName = item.titulo || 'Cliente / Paga';
      let recipientNit = 'N/A';
      let recipientPhone = 'N/A';
      let recipientAddress = 'N/A';

      if (isCartera && dep) {
        const deportistaNombre = `${dep.nombre_completo || ''} ${dep.apellidos || ''}`.trim();
        const tutorNombre = `${dep.tutor_nombre || ''} ${dep.tutor_apellidos || ''}`.trim();

        if (tutorNombre) {
          recipientName = `${tutorNombre} (Tutor de ${deportistaNombre})`;
          recipientNit = dep.tutor_numero_documento || dep.numero_documento || 'N/A';
          recipientPhone = dep.tutor_celular || dep.celular_deportista || 'N/A';
        } else {
          recipientName = deportistaNombre;
          recipientNit = dep.numero_documento || 'N/A';
          recipientPhone = dep.celular_deportista || 'N/A';
        }
        recipientAddress = dep.direccion || 'N/A';
      }

      receipt = {
        type: 'ingreso',
        number: `ING-${item.id.substring(0, 8).toUpperCase()}`,
        date: new Date(item.fecha).toLocaleDateString('es-CO'),
        paymentMethod: isCartera ? 'Transferencia / Plataforma' : 'Contado / Directo',
        clubNombre, clubNit, clubTelefono, clubDireccion, clubCiudad, clubLogoUrl, clubPaymentNotes,
        recipientName,
        recipientNit,
        recipientPhone,
        recipientAddress,
        itemConcept: item.titulo,
        itemDescription: item.subtitulo || item.notas || 'Ingreso registrado en plataforma',
        quantity: 1,
        unitPrice: Number(item.monto) || 0,
        totalAmount: Number(item.monto) || 0,
        comprobanteUrl: item.comprobante_url
      };
    } else if (type === 'nomina') {
      receipt = {
        type: 'nomina',
        number: `NOM-${item.periodo}-${item.id.substring(0, 6).toUpperCase()}`,
        date: item.fecha_pago ? new Date(item.fecha_pago).toLocaleDateString('es-CO') : new Date().toLocaleDateString('es-CO'),
        paymentMethod: 'Transferencia Bancaria',
        clubNombre, clubNit, clubTelefono, clubDireccion, clubCiudad, clubLogoUrl, clubPaymentNotes,
        recipientName: item.nombre_personal,
        recipientNit: 'N/A',
        itemConcept: `Pago de Nómina Periodo ${item.periodo} (${item.cargo || 'Personal'})`,
        itemDescription: item.notas || `Salario correspondiente a ${item.periodo}`,
        quantity: 1,
        unitPrice: Number(item.salario_base) || 0,
        bonuses: Number(item.bonificaciones) || 0,
        deductions: Number(item.deducciones) || 0,
        totalAmount: Number(item.total_pagar) || 0,
        comprobanteUrl: item.comprobante_url
      };
    } else {
      // compra
      receipt = {
        type: 'compra',
        number: `COM-${item.id.substring(0, 8).toUpperCase()}`,
        date: item.created_at ? new Date(item.created_at).toLocaleDateString('es-CO') : new Date().toLocaleDateString('es-CO'),
        paymentMethod: 'Factura de Venta / Contado',
        clubNombre, clubNit, clubTelefono, clubDireccion, clubCiudad, clubLogoUrl, clubPaymentNotes,
        recipientName: `${item.proveedor_nombre} ${item.nit_rut ? `(NIT: ${item.nit_rut})` : ''}`,
        recipientNit: item.nit_rut || 'N/A',
        itemConcept: item.titulo_compra,
        itemDescription: `Categoría: ${item.categoria}. Vencimiento: ${item.fecha_vencimiento || 'N/A'}. ${item.notas || ''}`,
        quantity: 1,
        unitPrice: Number(item.monto) || 0,
        totalAmount: Number(item.monto) || 0,
        comprobanteUrl: item.comprobante_url
      };
    }

    setReceiptModalData(receipt);
    setIsReceiptModalOpen(true);
  }

  // Create Manual Custom Income
  async function handleCreateIncome(e: React.FormEvent) {
    e.preventDefault();
    if (!targetClubId || !incomeForm.titulo || !incomeForm.monto) return;

    try {
      const { error } = await supabase
        .from('club_ingresos_manuales')
        .insert({
          club_id: targetClubId,
          titulo: incomeForm.titulo,
          categoria: incomeForm.categoria,
          monto: incomeForm.monto,
          fecha: incomeForm.fecha,
          notas: incomeForm.notas
        });

      if (error) throw error;

      setShowIncomeModal(false);
      setIncomeForm({
        titulo: '',
        categoria: 'Patrocinio',
        monto: 0,
        fecha: new Date().toISOString().split('T')[0],
        notas: ''
      });
      fetchManualIncomeRecords();
    } catch (err: any) {
      console.error("Error creating manual income:", err);
      alert("Error al registrar el ingreso: " + err.message);
    }
  }

  // Handle Payroll Submission
  async function handleCreatePayroll(e: React.FormEvent) {
    e.preventDefault();
    if (!targetClubId || !payrollForm.nombre_personal) return;

    try {
      const totalPagar = (Number(payrollForm.salario_base) || 0) + (Number(payrollForm.bonificaciones) || 0) - (Number(payrollForm.deducciones) || 0);

      const { error } = await supabase
        .from('nomina_registros')
        .insert({
          club_id: targetClubId,
          usuario_id: payrollForm.usuario_id || null,
          nombre_personal: payrollForm.nombre_personal,
          cargo: payrollForm.cargo,
          salario_base: payrollForm.salario_base,
          bonificaciones: payrollForm.bonificaciones,
          deducciones: payrollForm.deducciones,
          total_pagar: totalPagar,
          periodo: payrollForm.periodo || selectedPeriod,
          estado: 'pendiente',
          notas: payrollForm.notas
        });

      if (error) throw error;

      setShowPayrollModal(false);
      setPayrollForm({
        usuario_id: '',
        nombre_personal: '',
        cargo: 'Entrenador',
        salario_base: 0,
        bonificaciones: 0,
        deducciones: 0,
        periodo: selectedPeriod,
        notas: ''
      });
      fetchPayrollRecords();
    } catch (err: any) {
      console.error("Error creating payroll record:", err);
      alert("Error al registrar el pago de nómina: " + err.message);
    }
  }

  // Handle Purchase Submission
  async function handleCreatePurchase(e: React.FormEvent) {
    e.preventDefault();
    if (!targetClubId || !purchaseForm.titulo_compra || !purchaseForm.proveedor_nombre) return;

    try {
      const { error } = await supabase
        .from('compras_proveedores')
        .insert({
          club_id: targetClubId,
          proveedor_nombre: purchaseForm.proveedor_nombre,
          nit_rut: purchaseForm.nit_rut,
          categoria: purchaseForm.categoria,
          titulo_compra: purchaseForm.titulo_compra,
          monto: purchaseForm.monto,
          fecha_vencimiento: purchaseForm.fecha_vencimiento,
          estado: 'pendiente',
          notas: purchaseForm.notas
        });

      if (error) throw error;

      setShowPurchaseModal(false);
      setPurchaseForm({
        proveedor_nombre: '',
        nit_rut: '',
        categoria: 'Equipamiento',
        titulo_compra: '',
        monto: 0,
        fecha_vencimiento: new Date().toISOString().split('T')[0],
        notas: ''
      });
      fetchPurchaseRecords();
    } catch (err: any) {
      console.error("Error creating purchase record:", err);
      alert("Error al registrar la compra: " + err.message);
    }
  }

  // Toggle Payroll Status
  async function togglePayrollStatus(record: any) {
    const newStatus = record.estado === 'pagado' ? 'pendiente' : 'pagado';
    const fechaPago = newStatus === 'pagado' ? new Date().toISOString() : null;

    const { error } = await supabase
      .from('nomina_registros')
      .update({ estado: newStatus, fecha_pago: fechaPago })
      .eq('id', record.id);

    if (!error) {
      setPayrollRecords(prev => prev.map(r => r.id === record.id ? { ...r, estado: newStatus, fecha_pago: fechaPago } : r));
    }
  }

  // Toggle Purchase Status
  async function togglePurchaseStatus(record: any) {
    const newStatus = record.estado === 'pagado' ? 'pendiente' : 'pagado';
    const fechaPago = newStatus === 'pagado' ? new Date().toISOString() : null;

    const { error } = await supabase
      .from('compras_proveedores')
      .update({ estado: newStatus, fecha_pago: fechaPago })
      .eq('id', record.id);

    if (!error) {
      setPurchaseRecords(prev => prev.map(r => r.id === record.id ? { ...r, estado: newStatus, fecha_pago: fechaPago } : r));
    }
  }

  // Upload Voucher Comprobante
  async function handleVoucherUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedRecordForVoucher) return;

    try {
      setUploadingVoucher(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `vouchers/${Date.now()}_${Math.random().toString(36).substring(7)}.${fileExt}`;

      const { data: uploadData, error: uploadErr } = await supabase.storage
        .from('documents')
        .upload(fileName, file);

      if (uploadErr) throw uploadErr;

      const { data: publicUrlData } = supabase.storage.from('documents').getPublicUrl(fileName);
      const url = publicUrlData.publicUrl;

      const table = selectedRecordForVoucher.type === 'nomina' ? 'nomina_registros' : 'compras_proveedores';
      await supabase
        .from(table)
        .update({ comprobante_url: url, estado: 'pagado', fecha_pago: new Date().toISOString() })
        .eq('id', selectedRecordForVoucher.item.id);

      if (selectedRecordForVoucher.type === 'nomina') {
        fetchPayrollRecords();
      } else {
        fetchPurchaseRecords();
      }

      setShowVoucherModal(false);
      setSelectedRecordForVoucher(null);
    } catch (err: any) {
      console.error("Error uploading voucher:", err);
      alert("Error al subir el comprobante: " + err.message);
    } finally {
      setUploadingVoucher(false);
    }
  }

  // Income Calculations
  const totalCarteraIngresos = approvedCarteraIncome.reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
  const totalManualIngresos = manualIncomeRecords.reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
  const totalIngresos = totalCarteraIngresos + totalManualIngresos;

  // Expense Calculations
  const totalNominaMes = payrollRecords.reduce((acc, r) => acc + (Number(r.total_pagar) || 0), 0);
  const totalNominaPagada = payrollRecords.filter(r => r.estado === 'pagado').reduce((acc, r) => acc + (Number(r.total_pagar) || 0), 0);
  const totalNominaPendiente = totalNominaMes - totalNominaPagada;

  const totalComprasMes = purchaseRecords.reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
  const totalComprasPagadas = purchaseRecords.filter(r => r.estado === 'pagado').reduce((acc, r) => acc + (Number(r.monto) || 0), 0);
  const totalComprasPendientes = totalComprasMes - totalComprasPagadas;

  const totalEgresosMes = totalNominaMes + totalComprasMes;
  const balanceNeto = totalIngresos - totalEgresosMes;

  // Combined Incomes for Tab 1
  const allIncomesCombined = [
    ...approvedCarteraIncome.map(c => ({
      id: c.id,
      origen: 'cartera',
      titulo: c.titulo || 'Pago de Cartera',
      subtitulo: c.deportistas ? `Deportista: ${c.deportistas.nombre_completo || ''} ${c.deportistas.apellidos || ''}`.trim() : 'Cobro Cartera Aprobado',
      monto: Number(c.monto) || 0,
      fecha: c.fecha_pago || c.created_at,
      categoria: 'Cobro Cartera',
      comprobante_url: c.comprobante_url,
      deportistas: c.deportistas
    })),
    ...manualIncomeRecords.map(m => ({
      id: m.id,
      origen: 'manual',
      titulo: m.titulo,
      subtitulo: `Categoría: ${m.categoria}`,
      monto: Number(m.monto) || 0,
      fecha: m.fecha || m.created_at,
      categoria: m.categoria,
      comprobante_url: m.comprobante_url,
      notas: m.notas
    }))
  ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  // Filtered Combined Incomes
  const filteredIncomes = allIncomesCombined.filter(r => {
    const matchesSearch = r.titulo.toLowerCase().includes(searchTerm.toLowerCase()) || r.subtitulo.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  // Filtered Payroll
  const filteredPayroll = payrollRecords.filter(r => {
    const matchesSearch = r.nombre_personal.toLowerCase().includes(searchTerm.toLowerCase()) || (r.cargo || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || r.estado === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered Purchases
  const filteredPurchases = purchaseRecords.filter(r => {
    const matchesSearch = r.titulo_compra.toLowerCase().includes(searchTerm.toLowerCase()) || r.proveedor_nombre.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = categoryFilter === 'all' || r.categoria === categoryFilter;
    const matchesStatus = statusFilter === 'all' || r.estado === statusFilter;
    return matchesSearch && matchesCat && matchesStatus;
  });

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-8 animate-in fade-in pb-20">
      {/* Official Receipt / Invoice Modal */}
      <OfficialReceiptModal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        data={receiptModalData}
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-purple-500/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 rounded-2xl border border-purple-500/20">
            <Wallet size={32} />
          </div>
          <div>
            <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase italic tracking-tighter leading-none">
              Nómina, Compras & Ingresos
            </h1>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
              Gestión financiera unificada de ingresos de cartera, egresos y nómina
            </p>
          </div>
        </div>

        {/* Period Selector & Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white dark:bg-[#16171b] px-4 py-2 rounded-2xl border border-gray-100 dark:border-white/5">
            <Calendar size={16} className="text-gray-400" />
            <input 
              type="month"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="bg-transparent text-xs font-black uppercase text-gray-900 dark:text-white outline-none cursor-pointer"
            />
          </div>

          {activeTab === 'ingresos' ? (
            <Button
              onClick={() => setShowIncomeModal(true)}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider italic px-5 py-3 rounded-2xl shadow-lg shadow-emerald-500/20 gap-2"
            >
              <Plus size={16} /> Registrar Ingreso Extra
            </Button>
          ) : activeTab === 'nomina' ? (
            <Button
              onClick={() => setShowPayrollModal(true)}
              className="bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider italic px-5 py-3 rounded-2xl shadow-lg shadow-purple-500/20 gap-2"
            >
              <Plus size={16} /> Registrar Pago Nómina
            </Button>
          ) : activeTab === 'compras' ? (
            <Button
              onClick={() => setShowPurchaseModal(true)}
              className="bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider italic px-5 py-3 rounded-2xl shadow-lg shadow-purple-500/20 gap-2"
            >
              <Plus size={16} /> Registrar Compra / Gasto
            </Button>
          ) : null}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-2">
          <div className="flex items-center justify-between text-emerald-500">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Total Ingresos</span>
            <TrendingUp size={18} />
          </div>
          <p className="text-2xl font-black text-emerald-500 italic tracking-tight">
            {formatCurrency(totalIngresos)}
          </p>
          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">
            Cartera ({approvedCarteraIncome.length}) + Varios ({manualIncomeRecords.length})
          </p>
        </div>

        <div className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-2">
          <div className="flex items-center justify-between text-purple-500">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Total Egresos Mes</span>
            <TrendingDown size={18} />
          </div>
          <p className="text-2xl font-black text-gray-900 dark:text-white italic tracking-tight">
            {formatCurrency(totalEgresosMes)}
          </p>
          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Nómina + Compras</p>
        </div>

        <div className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-2">
          <div className="flex items-center justify-between text-amber-500">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Nómina Pendiente</span>
            <Clock size={18} />
          </div>
          <p className="text-2xl font-black text-amber-500 italic tracking-tight">
            {formatCurrency(totalNominaPendiente)}
          </p>
          <p className="text-[9px] font-bold text-amber-500/80 uppercase tracking-widest">Por liquidar este mes</p>
        </div>

        <div className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-2">
          <div className="flex items-center justify-between text-blue-500">
            <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Balance Neto</span>
            <Landmark size={18} />
          </div>
          <p className={cn("text-2xl font-black italic tracking-tight", balanceNeto >= 0 ? "text-emerald-500" : "text-red-500")}>
            {formatCurrency(balanceNeto)}
          </p>
          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Utilidad / Flujo Neto</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-gray-100 dark:bg-white/5 rounded-2xl w-fit flex-wrap">
        <button
          onClick={() => setActiveTab('ingresos')}
          className={cn(
            "px-6 py-3 rounded-xl text-xs font-black uppercase italic tracking-wider transition-all flex items-center gap-2",
            activeTab === 'ingresos'
              ? "bg-emerald-600 text-white shadow-lg shadow-emerald-500/20"
              : "text-gray-400 hover:text-gray-900 dark:hover:text-white"
          )}
        >
          <TrendingUp size={16} /> Ingresos ({allIncomesCombined.length})
        </button>

        <button
          onClick={() => setActiveTab('nomina')}
          className={cn(
            "px-6 py-3 rounded-xl text-xs font-black uppercase italic tracking-wider transition-all flex items-center gap-2",
            activeTab === 'nomina'
              ? "bg-purple-600 text-white shadow-lg shadow-purple-500/20"
              : "text-gray-400 hover:text-gray-900 dark:hover:text-white"
          )}
        >
          <Users size={16} /> Nómina Personal ({payrollRecords.length})
        </button>

        <button
          onClick={() => setActiveTab('compras')}
          className={cn(
            "px-6 py-3 rounded-xl text-xs font-black uppercase italic tracking-wider transition-all flex items-center gap-2",
            activeTab === 'compras'
              ? "bg-purple-600 text-white shadow-lg shadow-purple-500/20"
              : "text-gray-400 hover:text-gray-900 dark:hover:text-white"
          )}
        >
          <ShoppingBag size={16} /> Compras & Gastos ({purchaseRecords.length})
        </button>

        <button
          onClick={() => setActiveTab('balance')}
          className={cn(
            "px-6 py-3 rounded-xl text-xs font-black uppercase italic tracking-wider transition-all flex items-center gap-2",
            activeTab === 'balance'
              ? "bg-purple-600 text-white shadow-lg shadow-purple-500/20"
              : "text-gray-400 hover:text-gray-900 dark:hover:text-white"
          )}
        >
          <FileText size={16} /> Balance Financiero
        </button>
      </div>

      {/* Filters & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-[#16171b] p-4 rounded-3xl border border-gray-100 dark:border-white/5">
        <div className="flex items-center gap-3 bg-gray-50 dark:bg-white/5 px-4 py-2.5 rounded-2xl w-full sm:w-80">
          <Search size={18} className="text-gray-400" />
          <input
            type="text"
            placeholder={
              activeTab === 'ingresos' ? "Buscar por concepto o deportista..." :
              activeTab === 'nomina' ? "Buscar por nombre o cargo..." : "Buscar compra o proveedor..."
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-transparent text-xs font-bold text-gray-900 dark:text-white placeholder-gray-400 outline-none w-full"
          />
        </div>

        {activeTab !== 'ingresos' && (
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            {activeTab === 'compras' && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="bg-gray-50 dark:bg-white/5 text-xs font-bold text-gray-900 dark:text-white px-4 py-2.5 rounded-2xl border border-gray-100 dark:border-white/5 outline-none"
              >
                <option value="all">Todas las Categorías</option>
                <option value="Equipamiento">Equipamiento</option>
                <option value="Indumentaria">Indumentaria</option>
                <option value="Logística">Logística & Transporte</option>
                <option value="Arriendo">Arriendos / Sedes</option>
                <option value="Servicios">Servicios Públicos/Medicos</option>
                <option value="Varios">Varios</option>
              </select>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-gray-50 dark:bg-white/5 text-xs font-bold text-gray-900 dark:text-white px-4 py-2.5 rounded-2xl border border-gray-100 dark:border-white/5 outline-none"
            >
              <option value="all">Todos los Estados</option>
              <option value="pagado">Pagado</option>
              <option value="pendiente">Pendiente</option>
            </select>
          </div>
        )}
      </div>

      {/* TAB 0: INGRESOS ENTRANTES (CARTERA + MANUALES) */}
      {activeTab === 'ingresos' && (
        <div className="space-y-4">
          {loading ? (
            <div className="py-20 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-emerald-600 mx-auto"></div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-4">Cargando registros de ingresos...</p>
            </div>
          ) : filteredIncomes.length === 0 ? (
            <div className="py-16 text-center bg-white dark:bg-[#16171b] rounded-[40px] border border-dashed border-gray-200 dark:border-white/10 space-y-3">
              <TrendingUp className="w-12 h-12 text-gray-300 mx-auto" />
              <p className="text-xs font-black text-gray-400 uppercase italic">No se han registrado ingresos en este periodo.</p>
              <Button onClick={() => setShowIncomeModal(true)} size="sm" className="bg-emerald-600 text-white rounded-xl text-xs font-black uppercase">
                Registrar Ingreso Extra
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredIncomes.map((inc) => (
                <div 
                  key={inc.id}
                  className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-4 hover:border-emerald-500/30 transition-all group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-12 h-12 rounded-2xl flex items-center justify-center font-black text-base",
                        inc.origen === 'cartera' ? "bg-emerald-500/10 text-emerald-500" : "bg-blue-500/10 text-blue-500"
                      )}>
                        {inc.origen === 'cartera' ? <Receipt size={22} /> : <Tag size={22} />}
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-gray-900 dark:text-white uppercase italic tracking-tight leading-tight">
                          {inc.titulo}
                        </h4>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                          {inc.subtitulo}
                        </span>
                      </div>
                    </div>

                    <span className={cn(
                      "text-[9px] font-black uppercase italic px-2.5 py-1 rounded-full border shrink-0",
                      inc.origen === 'cartera'
                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                        : "bg-blue-500/10 text-blue-500 border-blue-500/30"
                    )}>
                      {inc.origen === 'cartera' ? '✓ APROBADO CARTERA' : inc.categoria.toUpperCase()}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-400 uppercase">Monto Ingresado:</span>
                    <span className="text-lg font-black text-emerald-500 italic">{formatCurrency(inc.monto)}</span>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-gray-400">Fecha: {new Date(inc.fecha).toLocaleDateString('es-CO')}</span>
                    
                    <button
                      onClick={() => openReceiptModal('ingreso', inc)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500 hover:text-white text-[9px] font-black uppercase italic transition-all flex items-center gap-1"
                    >
                      <Eye size={12} /> VER COMPROBANTE
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: NOMINA PERSONAL */}
      {activeTab === 'nomina' && (
        <div className="space-y-4">
          {loading ? (
            <div className="py-20 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-purple-600 mx-auto"></div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-4">Cargando registros de nómina...</p>
            </div>
          ) : filteredPayroll.length === 0 ? (
            <div className="py-16 text-center bg-white dark:bg-[#16171b] rounded-[40px] border border-dashed border-gray-200 dark:border-white/10 space-y-3">
              <Users className="w-12 h-12 text-gray-300 mx-auto" />
              <p className="text-xs font-black text-gray-400 uppercase italic">No hay registros de nómina para este periodo.</p>
              <Button onClick={() => setShowPayrollModal(true)} size="sm" className="bg-purple-600 text-white rounded-xl text-xs font-black uppercase">
                Registrar Primer Pago
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPayroll.map((record) => (
                <div 
                  key={record.id}
                  className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-4 hover:border-purple-500/30 transition-all group"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-400 flex items-center justify-center font-black text-base">
                        {record.nombre_personal.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-gray-900 dark:text-white uppercase italic tracking-tight leading-tight">
                          {record.nombre_personal}
                        </h4>
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                          {record.cargo || 'Personal'}
                        </span>
                      </div>
                    </div>

                    <span className={cn(
                      "text-[9px] font-black uppercase italic px-2.5 py-1 rounded-full border shrink-0",
                      record.estado === 'pagado'
                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                        : "bg-amber-500/10 text-amber-500 border-amber-500/30"
                    )}>
                      {record.estado === 'pagado' ? '✓ PAGADO' : 'PENDIENTE'}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2 text-xs">
                    <div className="flex justify-between text-gray-500">
                      <span>Salario Base:</span>
                      <span className="font-bold text-gray-900 dark:text-white">{formatCurrency(record.salario_base || 0)}</span>
                    </div>
                    {Number(record.bonificaciones) > 0 && (
                      <div className="flex justify-between text-emerald-500">
                        <span>Bonificaciones:</span>
                        <span className="font-bold">+{formatCurrency(record.bonificaciones)}</span>
                      </div>
                    )}
                    {Number(record.deducciones) > 0 && (
                      <div className="flex justify-between text-red-500">
                        <span>Deducciones:</span>
                        <span className="font-bold">-{formatCurrency(record.deducciones)}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex justify-between font-black text-sm text-gray-900 dark:text-white">
                      <span>Total A Pagar:</span>
                      <span className="text-purple-600 dark:text-purple-400 italic">{formatCurrency(record.total_pagar || 0)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      onClick={() => togglePayrollStatus(record)}
                      className="text-[10px] font-black uppercase italic tracking-wider text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                    >
                      <Check size={12} /> {record.estado === 'pagado' ? 'Marcar Pendiente' : 'Marcar Pagado'}
                    </button>

                    <button
                      onClick={() => openReceiptModal('nomina', record)}
                      className="px-3 py-1.5 rounded-xl bg-purple-500/10 text-purple-400 hover:bg-purple-500 hover:text-white text-[9px] font-black uppercase italic transition-all flex items-center gap-1"
                    >
                      <Eye size={12} /> VER COMPROBANTE
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPRAS & PROVEEDORES */}
      {activeTab === 'compras' && (
        <div className="space-y-4">
          {loading ? (
            <div className="py-20 text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-purple-600 mx-auto"></div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mt-4">Cargando compras y proveedores...</p>
            </div>
          ) : filteredPurchases.length === 0 ? (
            <div className="py-16 text-center bg-white dark:bg-[#16171b] rounded-[40px] border border-dashed border-gray-200 dark:border-white/10 space-y-3">
              <ShoppingBag className="w-12 h-12 text-gray-300 mx-auto" />
              <p className="text-xs font-black text-gray-400 uppercase italic">No hay registros de compras o gastos.</p>
              <Button onClick={() => setShowPurchaseModal(true)} size="sm" className="bg-purple-600 text-white rounded-xl text-xs font-black uppercase">
                Registrar Nueva Compra
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredPurchases.map((purchase) => (
                <div 
                  key={purchase.id}
                  className="p-6 rounded-[32px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-4 hover:border-purple-500/30 transition-all group"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-500 text-[8px] font-black uppercase tracking-wider">
                        {purchase.categoria}
                      </span>
                      <h4 className="text-sm font-black text-gray-900 dark:text-white uppercase italic tracking-tight leading-tight mt-2">
                        {purchase.titulo_compra}
                      </h4>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                        Proveedor: {purchase.proveedor_nombre} {purchase.nit_rut ? `(${purchase.nit_rut})` : ''}
                      </p>
                    </div>

                    <span className={cn(
                      "text-[9px] font-black uppercase italic px-2.5 py-1 rounded-full border shrink-0",
                      purchase.estado === 'pagado'
                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                        : "bg-amber-500/10 text-amber-500 border-amber-500/30"
                    )}>
                      {purchase.estado === 'pagado' ? '✓ PAGADO' : 'PENDIENTE'}
                    </span>
                  </div>

                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 space-y-2 text-xs">
                    <div className="flex justify-between text-gray-500">
                      <span>Monto Total:</span>
                      <span className="font-black text-sm text-purple-600 dark:text-purple-400 italic">{formatCurrency(purchase.monto || 0)}</span>
                    </div>
                    {purchase.fecha_vencimiento && (
                      <div className="flex justify-between text-gray-400 text-[10px]">
                        <span>Vencimiento:</span>
                        <span className="font-bold">{purchase.fecha_vencimiento}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      onClick={() => togglePurchaseStatus(purchase)}
                      className="text-[10px] font-black uppercase italic tracking-wider text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-1"
                    >
                      <Check size={12} /> {purchase.estado === 'pagado' ? 'Marcar Pendiente' : 'Marcar Pagado'}
                    </button>

                    <button
                      onClick={() => openReceiptModal('compra', purchase)}
                      className="px-3 py-1.5 rounded-xl bg-purple-500/10 text-purple-400 hover:bg-purple-500 hover:text-white text-[9px] font-black uppercase italic transition-all flex items-center gap-1"
                    >
                      <Eye size={12} /> VER COMPROBANTE
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BALANCE FINANCIERO */}
      {activeTab === 'balance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-8 rounded-[40px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-6">
              <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase italic tracking-tight flex items-center gap-2">
                <TrendingUp className="text-emerald-500" size={20} /> Resumen de Ingresos Entrantes
              </h3>

              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5">
                  <span className="text-xs font-bold text-gray-500 uppercase">Ingresos por Cartera (Cobros Aprobados)</span>
                  <span className="text-sm font-black text-emerald-500 italic">{formatCurrency(totalCarteraIngresos)}</span>
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5">
                  <span className="text-xs font-bold text-gray-500 uppercase">Ingresos Varios / Patrocinios</span>
                  <span className="text-sm font-black text-emerald-500 italic">{formatCurrency(totalManualIngresos)}</span>
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                  <span className="text-xs font-black uppercase tracking-wider">Gran Total Ingresos</span>
                  <span className="text-xl font-black italic">{formatCurrency(totalIngresos)}</span>
                </div>
              </div>
            </div>

            <div className="p-8 rounded-[40px] bg-white dark:bg-[#16171b] border border-gray-100 dark:border-white/5 space-y-6">
              <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase italic tracking-tight flex items-center gap-2">
                <TrendingDown className="text-purple-500" size={20} /> Resumen de Egresos Salientes
              </h3>

              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5">
                  <span className="text-xs font-bold text-gray-500 uppercase">Nómina de Personal</span>
                  <span className="text-sm font-black text-gray-900 dark:text-white italic">{formatCurrency(totalNominaMes)}</span>
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 dark:bg-white/5">
                  <span className="text-xs font-bold text-gray-500 uppercase">Compras & Gastos Operativos</span>
                  <span className="text-sm font-black text-gray-900 dark:text-white italic">{formatCurrency(totalComprasMes)}</span>
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
                  <span className="text-xs font-black uppercase tracking-wider">Gran Total Egresos</span>
                  <span className="text-xl font-black italic">{formatCurrency(totalEgresosMes)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* NET PROFIT / BALANCE CARD */}
          <div className={cn(
            "p-8 rounded-[40px] border flex flex-col sm:flex-row items-center justify-between gap-6",
            balanceNeto >= 0 ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500" : "bg-red-500/10 border-red-500/30 text-red-500"
          )}>
            <div>
              <span className="text-xs font-black uppercase tracking-widest opacity-80">Resultado Neto del Periodo</span>
              <h2 className="text-3xl font-black italic tracking-tighter mt-1">
                {balanceNeto >= 0 ? "SUPERÁVIT / UTILIDAD NETA" : "DÉFICIT FINANCIERO"}
              </h2>
            </div>
            <div className="text-right">
              <span className="text-4xl font-black italic tracking-tight">{formatCurrency(balanceNeto)}</span>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 0: REGISTRAR INGRESO EXTRA */}
      <Modal
        isOpen={showIncomeModal}
        onClose={() => setShowIncomeModal(false)}
        title="Registrar Ingreso Extra"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateIncome} className="space-y-4">
          <div>
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Concepto / Título del Ingreso *
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Patrocinio Marca Deportiva A"
              value={incomeForm.titulo}
              onChange={(e) => setIncomeForm(prev => ({ ...prev, titulo: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Categoría
              </label>
              <select
                value={incomeForm.categoria}
                onChange={(e) => setIncomeForm(prev => ({ ...prev, categoria: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              >
                <option value="Patrocinio">Patrocinio</option>
                <option value="Venta de Uniformes/Merch">Venta Merch / Uniformes</option>
                <option value="Entradas a Torneos">Entradas a Torneos</option>
                <option value="Donación">Donaciones</option>
                <option value="Otros">Otros Ingresos</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Monto (COP) *
              </label>
              <input
                type="number"
                required
                min="0"
                placeholder="0"
                value={incomeForm.monto}
                onChange={(e) => setIncomeForm(prev => ({ ...prev, monto: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Fecha del Recibo / Consignación
            </label>
            <input
              type="date"
              value={incomeForm.fecha}
              onChange={(e) => setIncomeForm(prev => ({ ...prev, fecha: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
            />
          </div>

          <div className="pt-4 flex gap-3">
            <Button type="button" variant="outline" onClick={() => setShowIncomeModal(false)} className="flex-1 py-3.5 rounded-2xl">
              Cancelar
            </Button>
            <Button type="submit" className="flex-1 py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase rounded-2xl">
              Guardar Ingreso
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 1: REGISTRAR NOMINA */}
      <Modal
        isOpen={showPayrollModal}
        onClose={() => setShowPayrollModal(false)}
        title="Registrar Pago de Nómina"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreatePayroll} className="space-y-4">
          <div>
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Seleccionar Colaborador (Staff / Entrenador)
            </label>
            <select
              value={payrollForm.usuario_id}
              onChange={(e) => {
                const sel = staffList.find(s => s.id === e.target.value);
                setPayrollForm(prev => ({
                  ...prev,
                  usuario_id: e.target.value,
                  nombre_personal: sel ? `${sel.nombre || ''} ${sel.apellidos || ''}`.trim() : prev.nombre_personal,
                  cargo: sel ? sel.rol.toUpperCase() : prev.cargo
                }));
              }}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
            >
              <option value="">-- Personal no registrado o Seleccionar --</option>
              {staffList.map(st => (
                <option key={st.id} value={st.id}>
                  {st.nombre} {st.apellidos} ({st.rol})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Nombre Completo Personal *
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Juan Pérez"
              value={payrollForm.nombre_personal}
              onChange={(e) => setPayrollForm(prev => ({ ...prev, nombre_personal: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Cargo / Función
              </label>
              <input
                type="text"
                placeholder="Ej. Entrenador Sub15"
                value={payrollForm.cargo}
                onChange={(e) => setPayrollForm(prev => ({ ...prev, cargo: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Periodo (Mes/Año)
              </label>
              <input
                type="month"
                required
                value={payrollForm.periodo}
                onChange={(e) => setPayrollForm(prev => ({ ...prev, periodo: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Salario Base (COP)
              </label>
              <input
                type="number"
                min="0"
                value={payrollForm.salario_base}
                onChange={(e) => setPayrollForm(prev => ({ ...prev, salario_base: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Bonos (+)
              </label>
              <input
                type="number"
                min="0"
                value={payrollForm.bonificaciones}
                onChange={(e) => setPayrollForm(prev => ({ ...prev, bonificaciones: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Deducciones (-)
              </label>
              <input
                type="number"
                min="0"
                value={payrollForm.deducciones}
                onChange={(e) => setPayrollForm(prev => ({ ...prev, deducciones: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/20 flex justify-between items-center">
            <span className="text-xs font-black uppercase text-purple-400">Total Liquidado:</span>
            <span className="text-xl font-black text-purple-400 italic">
              {formatCurrency((payrollForm.salario_base || 0) + (payrollForm.bonificaciones || 0) - (payrollForm.deducciones || 0))}
            </span>
          </div>

          <div className="pt-4 flex gap-3">
            <Button type="button" variant="outline" onClick={() => setShowPayrollModal(false)} className="flex-1 py-3.5 rounded-2xl">
              Cancelar
            </Button>
            <Button type="submit" className="flex-1 py-3.5 bg-purple-600 hover:bg-purple-500 text-white font-black uppercase rounded-2xl">
              Guardar Registro
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: REGISTRAR COMPRA */}
      <Modal
        isOpen={showPurchaseModal}
        onClose={() => setShowPurchaseModal(false)}
        title="Registrar Compra / Gasto Operativo"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreatePurchase} className="space-y-4">
          <div>
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Título / Descripción de Compra *
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Compra de Balones Golty #5 (20 unidades)"
              value={purchaseForm.titulo_compra}
              onChange={(e) => setPurchaseForm(prev => ({ ...prev, titulo_compra: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Nombre del Proveedor *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Deportes El Balón"
                value={purchaseForm.proveedor_nombre}
                onChange={(e) => setPurchaseForm(prev => ({ ...prev, proveedor_nombre: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                NIT / RUT (Opcional)
              </label>
              <input
                type="text"
                placeholder="Ej. 900.123.456-7"
                value={purchaseForm.nit_rut}
                onChange={(e) => setPurchaseForm(prev => ({ ...prev, nit_rut: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Categoría de Gasto
              </label>
              <select
                value={purchaseForm.categoria}
                onChange={(e) => setPurchaseForm(prev => ({ ...prev, categoria: e.target.value }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              >
                <option value="Equipamiento">Equipamiento</option>
                <option value="Indumentaria">Indumentaria</option>
                <option value="Logística">Logística & Transporte</option>
                <option value="Arriendo">Arriendo de Sedes</option>
                <option value="Servicios">Servicios Médicos / Públicos</option>
                <option value="Varios">Varios</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
                Monto Total (COP) *
              </label>
              <input
                type="number"
                required
                min="0"
                placeholder="0"
                value={purchaseForm.monto}
                onChange={(e) => setPurchaseForm(prev => ({ ...prev, monto: parseFloat(e.target.value) || 0 }))}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">
              Fecha Vencimiento Factura
            </label>
            <input
              type="date"
              value={purchaseForm.fecha_vencimiento}
              onChange={(e) => setPurchaseForm(prev => ({ ...prev, fecha_vencimiento: e.target.value }))}
              className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl p-3.5 text-xs font-bold text-gray-900 dark:text-white outline-none"
            />
          </div>

          <div className="pt-4 flex gap-3">
            <Button type="button" variant="outline" onClick={() => setShowPurchaseModal(false)} className="flex-1 py-3.5 rounded-2xl">
              Cancelar
            </Button>
            <Button type="submit" className="flex-1 py-3.5 bg-purple-600 hover:bg-purple-500 text-white font-black uppercase rounded-2xl">
              Guardar Compra
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: UPLOAD COMPROBANTE / FACTURA */}
      <Modal
        isOpen={showVoucherModal}
        onClose={() => {
          setShowVoucherModal(false);
          setSelectedRecordForVoucher(null);
        }}
        title="Subir Comprobante de Pago"
        maxWidth="max-w-md"
      >
        <div className="space-y-6 text-center">
          <p className="text-xs text-gray-500 italic">
            Selecciona la imagen o archivo PDF del comprobante de transferencia o factura cancelada para respaldar el egreso.
          </p>

          <label className="border-2 border-dashed border-purple-500/30 rounded-3xl p-8 flex flex-col items-center justify-center cursor-pointer hover:border-purple-500 transition-all bg-purple-500/5">
            <Upload className="w-10 h-10 text-purple-500 mb-2 animate-bounce" />
            <span className="text-xs font-black text-purple-600 dark:text-purple-400 uppercase italic">
              {uploadingVoucher ? 'Subiendo archivo...' : 'Haz clic para seleccionar archivo'}
            </span>
            <input 
              type="file" 
              accept="image/*,application/pdf"
              onChange={handleVoucherUpload}
              disabled={uploadingVoucher}
              className="hidden" 
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
