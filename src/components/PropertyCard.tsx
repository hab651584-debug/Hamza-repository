import React, { useState } from 'react';
import { BedDouble, Bath, Heart, Home, MapPin, Maximize2 } from 'lucide-react';
import { Property } from '../types';
import { formatPKR } from '../lib/api';

interface PropertyCardProps {
  property: Property;
  onSelect: (property: Property) => void;
  onToggleFavourite: (propertyId: number, e: React.MouseEvent) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  onSelect,
  onToggleFavourite,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const coverUrl = property.images?.[0]?.imageUrl || '';
  const totalPhotos = property.images?.length || 0;

  return (
    <article
      onClick={() => onSelect(property)}
      className="group cursor-pointer bg-white rounded-2xl border border-[#E4E2F1] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[#CBC6EA]"
    >
      <div className="relative aspect-[4/3] bg-[#EFEFF7] overflow-hidden">
        {!imgFailed && coverUrl ? (
          <img
            src={coverUrl}
            alt={property.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#EFEFF7] to-[#E4E2F1] text-[#5E597A] p-4 text-center">
            <Home className="w-8 h-8 mb-2 text-[#4626A8]" />
            <span className="text-xs font-medium line-clamp-1">{property.title}</span>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#14112B]/70 via-[#14112B]/25 to-transparent pointer-events-none" />

        <button
          type="button"
          aria-label={property.isFavourited ? 'Remove from saved' : 'Save property'}
          onClick={(e) => onToggleFavourite(property.id, e)}
          className="absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/90 backdrop-blur-sm text-[#14112B] hover:bg-white transition-colors focus-visible:outline-2 focus-visible:outline-[#4626A8]"
        >
          <Heart
            className={`w-5 h-5 transition-colors ${
              property.isFavourited
                ? 'fill-[#E11D48] text-[#E11D48]'
                : 'text-[#4626A8]'
            }`}
          />
        </button>

        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white/95 font-medium">
          <span className="truncate">
            {property.featured ? 'Featured' : property.furnishing}
          </span>
          {totalPhotos > 0 && (
            <span className="font-mono tabular-nums bg-[#14112B]/70 px-2 py-0.5 rounded-md">
              1/{totalPhotos}
            </span>
          )}
        </div>
      </div>

      <div className="p-4 flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-xs text-[#5E597A] truncate">
          <span className="font-medium text-[#4626A8]">{property.categoryName}</span>
          <span aria-hidden="true">·</span>
          <MapPin className="w-3.5 h-3.5 shrink-0 text-[#5E597A]" />
          <span className="truncate">
            {property.areaName ? `${property.areaName}, ` : ''}
            {property.cityName}
          </span>
        </div>

        <h3 className="text-base font-semibold text-[#14112B] leading-snug line-clamp-1">
          {property.title}
        </h3>

        <div className="flex items-center gap-3 text-xs text-[#5E597A] pt-0.5 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <BedDouble className="w-3.5 h-3.5" />
            {property.bedrooms} Bed
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Bath className="w-3.5 h-3.5" />
            {property.bathrooms} Bath
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Maximize2 className="w-3.5 h-3.5" />
            {property.areaSqft.toLocaleString()} sqft
          </span>
        </div>

        <div className="pt-2 mt-1 border-t border-[#F0EEF8] flex items-baseline justify-between">
          <div className="font-display text-lg font-bold text-[#14112B] tabular-nums">
            {formatPKR(property.monthlyRent)}
            <span className="text-xs font-normal text-[#5E597A]"> /month</span>
          </div>
          {property.owner?.sellerVerified && (
            <span className="text-xs font-medium text-[#15803D]">
              Verified Host
            </span>
          )}
        </div>
      </div>
    </article>
  );
};
