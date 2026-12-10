import React, { useState } from 'react';
import {
  ChevronLeft,
  Cloud,
  Edit3,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import { usePos } from '../../store/posStore';
import { SavedCustomer } from '../../types/pos';
import { formatINR } from '../../utils/money';
import { ModalSheet } from './ModalSheet';

interface CustomersScreenProps {
  onBack: () => void;
  onOpenCloudSync: () => void;
}

export const CustomersScreen: React.FC<CustomersScreenProps> = ({
  onBack,
  onOpenCloudSync,
}) => {
  const {
    customers,
    googleSheets,
    addSavedCustomer,
    updateSavedCustomer,
    deleteSavedCustomer,
  } = usePos();

  const [query, setQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SavedCustomer | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setGstin('');
    setAddress('');
    setNotes('');
    setEditorOpen(true);
  };

  const openEdit = (c: SavedCustomer) => {
    setEditing(c);
    setName(c.name);
    setPhone(c.phone || '');
    setGstin(c.gstin || '');
    setAddress(c.address || '');
    setNotes(c.notes || '');
    setEditorOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      updateSavedCustomer(editing.id, {
        name: name.trim(),
        phone: phone.trim(),
        gstin: gstin.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    } else {
      addSavedCustomer({
        name: name.trim(),
        phone: phone.trim(),
        gstin: gstin.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    }
    setEditorOpen(false);
  };

  const filtered = customers.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.gstin || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      {/* Safe-area header — inner row strictly below status bar */}
      <header className="shrink-0 bg-white border-b border-[#ECEEF5] pt-[env(safe-area-inset-top,0px)]">
        <div className="px-3 h-[54px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] min-w-[36px] -ml-1 flex items-center justify-center text-[#20212B]"
              aria-label="Back"
            >
              <ChevronLeft className="w-[22px] h-[22px]" strokeWidth={2} />
            </button>
            <h1 className="text-[17px] font-semibold text-[#20212B] truncate">Customers</h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenCloudSync}
              className="h-8 px-2.5 rounded-full bg-[#F3F4FA] text-[#20212B] text-[12px] font-medium flex items-center gap-1 hover:bg-[#ECECFA]"
              title="Google Sheet Sync"
            >
              <Cloud
                className={`w-3.5 h-3.5 ${
                  googleSheets.connected ? 'text-[#15803D]' : 'text-[#5D5E6E]'
                }`}
              />
              <span>{googleSheets.connected ? 'Synced' : 'Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="h-8 px-3 rounded-full bg-[#3546FF] text-white text-[12.5px] font-semibold flex items-center gap-1 hover:bg-[#2838EB]"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
              Add
            </button>
          </div>
        </div>
      </header>

      <div className="px-4 py-2.5 border-b border-[#ECEEF5]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B6D7E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer by name or phone…"
            className="w-full h-9 pl-9 pr-3 rounded-[10px] bg-[#F7F7FC] text-[13.5px] text-[#20212B] placeholder:text-[#8C8D9D] focus:outline-none focus:ring-1 focus:ring-[#3546FF]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-8">
        {filtered.length === 0 ? (
          <div className="py-12 flex flex-col items-center text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#ECECFA] text-[#3546FF] flex items-center justify-center mb-3">
              <User className="w-5 h-5" />
            </div>
            <p className="text-[14.5px] font-semibold text-[#20212B]">
              {customers.length === 0 ? 'No saved customers yet' : 'No matching customers'}
            </p>
            <p className="text-[12.5px] text-[#6B6D7E] mt-1 max-w-[250px]">
              Save regular buyers once so you can pick them with one tap on the Cart screen and
              sync them to your Google Sheet.
            </p>
            {customers.length === 0 && (
              <button
                type="button"
                onClick={openCreate}
                className="mt-4 h-10 px-5 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
              >
                Add first customer
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#ECEEF5]">
            {filtered.map((c) => (
              <div key={c.id} className="py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-[10px] bg-[#ECECFA] text-[#4854E8] font-semibold text-[13.5px] flex items-center justify-center shrink-0">
                  {(c.name[0] || 'C').toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-[#20212B] truncate">{c.name}</p>
                  <p className="text-[12px] text-[#6B6D7E] truncate mt-0.5 flex items-center gap-1.5">
                    {c.phone && (
                      <span className="inline-flex items-center gap-0.5 tabular-nums">
                        <Phone className="w-3 h-3" />
                        {c.phone}
                      </span>
                    )}
                    {c.phone && <span aria-hidden="true">·</span>}
                    <span className="tabular-nums">
                      {c.totalBillsCount} {c.totalBillsCount === 1 ? 'bill' : 'bills'} ·{' '}
                      {formatINR(c.totalSpentPaise)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="w-8 h-8 rounded-lg bg-[#F7F7FC] hover:bg-[#ECECFA] text-[#5D5E6E] flex items-center justify-center shrink-0"
                  aria-label={`Edit ${c.name}`}
                >
                  <Edit3 className="w-3.5 h-3.5" strokeWidth={1.8} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ModalSheet
        open={editorOpen}
        title={editing ? 'Edit customer' : 'Add customer'}
        subtitle="Saved locally and synced automatically if Google Sheet is connected."
        onClose={() => setEditorOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Customer name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amit Verma"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Phone / WhatsApp number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[14px] tabular-nums focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              GSTIN (optional)
            </label>
            <input
              type="text"
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="29XXXXX1234X1Z5"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] font-mono uppercase focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Address (optional)
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street / locality"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#6B6D7E] mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Regular buyer / wholesale"
              className="w-full h-10 px-3 rounded-[10px] border border-[#DCE0EC] text-[13.5px] focus:outline-none focus:border-[#3546FF]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            {editing && (
              <button
                type="button"
                onClick={() => {
                  deleteSavedCustomer(editing.id);
                  setEditorOpen(false);
                }}
                className="h-10 px-3.5 rounded-full border border-[#FECDD3] text-[#E11D48] text-[13px] font-medium flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
            <button
              type="submit"
              className="flex-1 h-10 rounded-full bg-[#3546FF] text-white text-[13.5px] font-semibold hover:bg-[#2838EB]"
            >
              Save customer
            </button>
          </div>
        </form>
      </ModalSheet>
    </div>
  );
};
