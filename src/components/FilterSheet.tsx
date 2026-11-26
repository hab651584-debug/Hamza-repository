import React from 'react';
import { X, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { Area, Category, City, PropertyFilters } from '../types';

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  filters: PropertyFilters;
  onChange: (next: PropertyFilters) => void;
  onApply: () => void;
  onReset: () => void;
  cities: City[];
  areas: Area[];
  categories: Category[];
}

const FACILITY_OPTIONS = [
  'Parking',
  'Security',
  'Garden',
  'Backup Power',
  'AC Units',
  'Elevator',
  'Wi-Fi',
  'Gas',
  'Terrace',
  'Separate Meter',
];

export const FilterSheet: React.FC<FilterSheetProps> = ({
  open,
  onClose,
  filters,
  onChange,
  onApply,
  onReset,
  cities,
  areas,
  categories,
}) => {
  if (!open) return null;

  const filteredAreas = filters.cityId
    ? areas.filter((a) => String(a.cityId) === filters.cityId)
    : areas;

  const toggleFacility = (fac: string) => {
    const exists = filters.facilities.includes(fac);
    const next = exists
      ? filters.facilities.filter((f) => f !== fac)
      : [...filters.facilities, fac];
    onChange({ ...filters, facilities: next });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#14112B]/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-[#E4E2F1]">
        <div className="flex items-center justify-between px-5 py-4 bg-[#4626A8] text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-5 h-5" />
            <h2 className="text-base font-semibold">Filter Properties</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                City
              </label>
              <select
                value={filters.cityId}
                onChange={(e) =>
                  onChange({ ...filters, cityId: e.target.value, areaId: '' })
                }
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm text-[#14112B] focus:outline-none focus:border-[#4626A8]"
              >
                <option value="">All Cities</option>
                {cities.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                Area / Sector
              </label>
              <select
                value={filters.areaId}
                onChange={(e) => onChange({ ...filters, areaId: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm text-[#14112B] focus:outline-none focus:border-[#4626A8]"
              >
                <option value="">All Areas</option>
                {filteredAreas.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-2">
              Monthly Rent Range (PKR)
            </label>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                step={5000}
                placeholder="Min (e.g. 20000)"
                value={filters.minRent}
                onChange={(e) => onChange({ ...filters, minRent: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums focus:outline-none focus:border-[#4626A8]"
              />
              <input
                type="number"
                min={0}
                step={5000}
                placeholder="Max (e.g. 120000)"
                value={filters.maxRent}
                onChange={(e) => onChange({ ...filters, maxRent: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] text-sm tabular-nums focus:outline-none focus:border-[#4626A8]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-2">
              Property Type
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChange({ ...filters, categoryId: '' })}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  filters.categoryId === ''
                    ? 'bg-[#4626A8] text-white border-[#4626A8]'
                    : 'bg-[#F7F7FB] text-[#14112B] border-[#E4E2F1] hover:border-[#4626A8]'
                }`}
              >
                All Types
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    onChange({ ...filters, categoryId: String(cat.id) })
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    filters.categoryId === String(cat.id)
                      ? 'bg-[#4626A8] text-white border-[#4626A8]'
                      : 'bg-[#F7F7FB] text-[#14112B] border-[#E4E2F1] hover:border-[#4626A8]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                Min Bedrooms
              </label>
              <select
                value={filters.bedrooms}
                onChange={(e) => onChange({ ...filters, bedrooms: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm focus:outline-none focus:border-[#4626A8]"
              >
                <option value="">Any</option>
                <option value="1">1+ Bedroom</option>
                <option value="2">2+ Bedrooms</option>
                <option value="3">3+ Bedrooms</option>
                <option value="4">4+ Bedrooms</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                Min Bathrooms
              </label>
              <select
                value={filters.bathrooms}
                onChange={(e) =>
                  onChange({ ...filters, bathrooms: e.target.value })
                }
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm focus:outline-none focus:border-[#4626A8]"
              >
                <option value="">Any</option>
                <option value="1">1+ Bath</option>
                <option value="2">2+ Baths</option>
                <option value="3">3+ Baths</option>
                <option value="4">4+ Baths</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                Furnishing
              </label>
              <select
                value={filters.furnishing}
                onChange={(e) =>
                  onChange({ ...filters, furnishing: e.target.value })
                }
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm focus:outline-none focus:border-[#4626A8]"
              >
                <option value="All">Any Furnishing</option>
                <option value="Furnished">Furnished</option>
                <option value="Semi-Furnished">Semi-Furnished</option>
                <option value="Unfurnished">Unfurnished</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#5E597A] mb-1.5">
                Sort By
              </label>
              <select
                value={filters.sort}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    sort: e.target.value as PropertyFilters['sort'],
                  })
                }
                className="w-full h-11 px-3 rounded-xl border border-[#E4E2F1] bg-white text-sm focus:outline-none focus:border-[#4626A8]"
              >
                <option value="newest">Newest First</option>
                <option value="rent_asc">Rent: Low to High</option>
                <option value="rent_desc">Rent: High to Low</option>
                <option value="popular">Most Viewed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#5E597A] mb-2">
              Facilities & Features
            </label>
            <div className="flex flex-wrap gap-2">
              {FACILITY_OPTIONS.map((fac) => {
                const active = filters.facilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#EAE4FC] text-[#4626A8] border-[#4626A8]'
                        : 'bg-white text-[#5E597A] border-[#E4E2F1] hover:border-[#4626A8]'
                    }`}
                  >
                    {fac}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[#E4E2F1] bg-[#F7F7FB] flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onReset}
            className="h-11 px-4 rounded-xl border border-[#E4E2F1] bg-white text-sm font-medium text-[#14112B] hover:bg-[#F0EEF8] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              onApply();
              onClose();
            }}
            className="flex-1 h-11 px-5 rounded-xl bg-[#4626A8] hover:bg-[#381D8A] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
};
