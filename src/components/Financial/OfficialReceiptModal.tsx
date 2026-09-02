import React from 'react';
import { Modal } from '../ui/Modal';
import { Printer, Download, X } from 'lucide-react';
import { formatCurrency } from '../../utils/formatUtils';

export interface ReceiptData {
  type: 'ingreso' | 'nomina' | 'compra';
  number: string;
  date: string;
  paymentMethod?: string;
  
  // Issuer (Club)
  clubNombre: string;
  clubNit?: string;
  clubTelefono?: string;
  clubDireccion?: string;
  clubCiudad?: string;
  clubLogoUrl?: string;
  clubPaymentNotes?: string;

  // Recipient (Client, Employee, or Supplier)
  recipientName: string;
  recipientNit?: string;
  recipientAddress?: string;
  recipientPhone?: string;

  // Item Details
  itemConcept: string;
  itemDescription?: string;
  quantity?: number;
  unitPrice: number;
  bonuses?: number;
  deductions?: number;
  totalAmount: number;

  comprobanteUrl?: string;
}

interface OfficialReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ReceiptData | null;
}

export default function OfficialReceiptModal({ isOpen, onClose, data }: OfficialReceiptModalProps) {
  if (!data) return null;

  const handlePrint = () => {
    window.print();
  };

  const getTitle = () => {
    switch (data.type) {
      case 'ingreso': return 'RECIBO DE INGRESO';
      case 'nomina': return 'RECIBO DE PAGO NÓMINA';
      case 'compra': return 'COMPROBANTE DE COMPRA / GASTO';
      default: return 'COMPROBANTE OFICIAL';
    }
  };

  const hash = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={getTitle()} maxWidth="max-w-4xl">
      <div className="space-y-6">
        {/* Printable Area */}
        <div id="printable-receipt" className="bg-white text-slate-900 p-8 rounded-2xl border border-slate-200 shadow-sm font-sans space-y-6 text-xs leading-relaxed">
          {/* Print specific CSS */}
          <style>{`
            @media print {
              body * { visibility: hidden; }
              #printable-receipt, #printable-receipt * { visibility: visible; }
              #printable-receipt { position: absolute; left: 0; top: 0; width: 100%; padding: 20px; border: none; shadow: none; }
            }
          `}</style>

          {/* Header Row */}
          <div className="flex flex-col md:flex-row justify-between items-start border-b border-slate-200 pb-6 gap-6">
            {/* Club Logo & Info */}
            <div className="flex gap-4 items-start">
              {data.clubLogoUrl ? (
                <img src={data.clubLogoUrl} alt={data.clubNombre} className="w-20 h-20 object-contain rounded-xl border border-slate-100" />
              ) : (
                <div className="w-16 h-16 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-black text-xl">
                  {data.clubNombre.charAt(0)}
                </div>
              )}
              <div className="space-y-1">
                <h2 className="text-base font-black text-slate-900 uppercase tracking-tight">{data.clubNombre}</h2>
                <p><span className="font-bold">NIT / ID:</span> {data.clubNit || '900.123.456-1'}</p>
                <p><span className="font-bold">Teléfono:</span> {data.clubTelefono || '+57 300 000 0000'}</p>
                <p><span className="font-bold">Dirección:</span> {data.clubDireccion || 'Sede Principal'}, {data.clubCiudad || 'Colombia'}</p>
                <p><span className="font-bold">Condición IVA:</span> No Aplica</p>
                <p><span className="font-bold">Responsabilidad Fiscal:</span> No Aplica - Otros</p>
              </div>
            </div>

            {/* Document Header Title & Meta */}
            <div className="text-right space-y-2 border-l md:border-l-0 md:pl-0 pl-4 border-slate-100">
              <h1 className="text-lg font-black text-slate-900 uppercase tracking-tighter text-purple-700">{getTitle()}</h1>
              <div className="space-y-0.5 text-[11px]">
                <p><span className="font-bold">Número:</span> <span className="font-mono font-bold text-slate-900">{data.number}</span></p>
                <p><span className="font-bold">Fecha:</span> {data.date}</p>
                <p><span className="font-bold">Forma de pago:</span> Contado</p>
                <p><span className="font-bold">Medio de pago:</span> {data.paymentMethod || 'Transferencia / Electrónico'}</p>
              </div>
            </div>
          </div>

          {/* Client / Recipient Info Box */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p><span className="font-bold uppercase">Sr. (es) / Dirigido a:</span> {data.recipientName}</p>
              {data.recipientAddress && <p><span className="font-bold uppercase">Dirección:</span> {data.recipientAddress}</p>}
            </div>
            <div>
              <p><span className="font-bold uppercase">NIT / Cédula:</span> {data.recipientNit || 'N/A'}</p>
              {data.recipientPhone && <p><span className="font-bold uppercase">Teléfono:</span> {data.recipientPhone}</p>}
            </div>
          </div>

          {/* Table Items */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-sky-100/80 text-sky-950 font-bold border-b border-sky-200">
                  <th className="p-2.5">Lin. Cód.</th>
                  <th className="p-2.5">Artículo / Concepto</th>
                  <th className="p-2.5">Observaciones</th>
                  <th className="p-2.5 text-center">Cant.</th>
                  <th className="p-2.5 text-center">Unidad</th>
                  <th className="p-2.5 text-center">IVA%</th>
                  <th className="p-2.5 text-right">Precio</th>
                  <th className="p-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="p-2.5 font-mono text-slate-400">1</td>
                  <td className="p-2.5 font-bold text-slate-900">{data.itemConcept}</td>
                  <td className="p-2.5 text-slate-500 italic">{data.itemDescription || 'Sin observaciones'}</td>
                  <td className="p-2.5 text-center">{data.quantity || 1}.00</td>
                  <td className="p-2.5 text-center">Und</td>
                  <td className="p-2.5 text-center">0%</td>
                  <td className="p-2.5 text-right">{formatCurrency(data.unitPrice)}</td>
                  <td className="p-2.5 text-right font-bold text-slate-900">{formatCurrency(data.unitPrice)}</td>
                </tr>

                {Number(data.bonuses) > 0 && (
                  <tr className="bg-emerald-50/50">
                    <td className="p-2.5 font-mono text-emerald-600">2</td>
                    <td className="p-2.5 font-bold text-emerald-700">Bonificación Adicional (+)</td>
                    <td className="p-2.5 text-emerald-600">Bono por desempeño o concepto extraordinario</td>
                    <td className="p-2.5 text-center">1.00</td>
                    <td className="p-2.5 text-center">Und</td>
                    <td className="p-2.5 text-center">0%</td>
                    <td className="p-2.5 text-right">{formatCurrency(data.bonuses || 0)}</td>
                    <td className="p-2.5 text-right font-bold text-emerald-700">+{formatCurrency(data.bonuses || 0)}</td>
                  </tr>
                )}

                {Number(data.deductions) > 0 && (
                  <tr className="bg-red-50/50">
                    <td className="p-2.5 font-mono text-red-600">3</td>
                    <td className="p-2.5 font-bold text-red-700">Deducción / Descuento (-)</td>
                    <td className="p-2.5 text-red-600">Deducciones de nómina o retención aplicada</td>
                    <td className="p-2.5 text-center">1.00</td>
                    <td className="p-2.5 text-center">Und</td>
                    <td className="p-2.5 text-center">0%</td>
                    <td className="p-2.5 text-right">-{formatCurrency(data.deductions || 0)}</td>
                    <td className="p-2.5 text-right font-bold text-red-700">-{formatCurrency(data.deductions || 0)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bottom Grid: Legal / Bank Info & Totals */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
            <div className="md:col-span-2 space-y-2 text-[10px] text-slate-500 italic">
              <p>
                Esta constancia o recibo avala la transacción registrada en la plataforma del club. Se expide para control interno y contable de conformidad con los estatutos del club.
              </p>
              {data.clubPaymentNotes && (
                <div className="not-italic bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-0.5 text-slate-700">
                  <span className="font-bold block uppercase text-[9px]">Instrucciones / Datos de Pago:</span>
                  <p>{data.clubPaymentNotes}</p>
                </div>
              )}
              <p className="font-mono text-[9px] text-slate-400">
                Fecha y hora de generación: {new Date().toLocaleString('es-CO')} | CUFE / HASH: {hash}
              </p>
            </div>

            <div className="space-y-1.5 border-t md:border-t-0 md:border-l border-slate-200 md:pl-6 pt-3 md:pt-0">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span className="font-bold">{formatCurrency(data.unitPrice + (data.bonuses || 0))}</span>
              </div>
              {Number(data.deductions) > 0 && (
                <div className="flex justify-between text-red-600">
                  <span>Descuento / Deducción:</span>
                  <span className="font-bold">-{formatCurrency(data.deductions || 0)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-300">
                <span>TOTAL LIQUIDADO:</span>
                <span className="text-purple-700">{formatCurrency(data.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          {data.comprobanteUrl ? (
            <a
              href={data.comprobanteUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl bg-purple-500/10 text-purple-600 hover:bg-purple-600 hover:text-white font-bold text-xs transition-all"
            >
              Ver Adjunto Original
            </a>
          ) : <div />}

          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-bold transition-all"
            >
              Cerrar
            </button>
            <button
              onClick={handlePrint}
              className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-purple-500/20 transition-all"
            >
              <Printer size={16} /> Imprimir / Exportar PDF
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
