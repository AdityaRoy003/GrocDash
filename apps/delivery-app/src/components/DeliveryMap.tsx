import { MapPin, Navigation, Store, Home } from 'lucide-react';
import { Button, Card } from '@grocdash/ui';

/**
 * Honest live GPS & navigation handoff panel.
 * Displays real rider coordinates (when permission granted) and store/customer drop points.
 * Never fabricates coordinates or simulated routes.
 */
export function DeliveryMap({
  riderLocation,
  storeName,
  storeLocation,
  customerAddress,
  customerLocation,
  distanceKm,
  etaMinutes,
  onShareGps,
  sharingGps,
}: {
  riderLocation?: { lat: number; lng: number } | null;
  storeName?: string;
  storeLocation?: { lat: number; lng: number } | null;
  customerAddress?: string;
  customerLocation?: { lat: number; lng: number } | null;
  distanceKm?: number;
  etaMinutes?: number;
  onShareGps: () => void;
  sharingGps: boolean;
}) {
  const dest = customerLocation || storeLocation;
  const mapsUrl = dest
    ? `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}${riderLocation ? `&origin=${riderLocation.lat},${riderLocation.lng}` : ''}`
    : null;

  return (
    <Card className="overflow-hidden border border-[#123C2A]/12">
      <div className="bg-gradient-to-br from-[#09251A] to-[#123C2A] text-white p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-extrabold text-[#A8E64C] inline-flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${riderLocation ? 'bg-[#A8E64C] animate-pulse' : 'bg-[#FFB84D]'}`} />
            {riderLocation ? 'GPS Connected' : 'Awaiting GPS Permission'}
          </span>
          {(distanceKm || etaMinutes) && (
            <span className="font-bold text-white/85">
              {distanceKm ? `${distanceKm} km` : ''} {etaMinutes ? `• ~${etaMinutes} min` : ''}
            </span>
          )}
        </div>

        {/* Clean schematic route strip using real metadata */}
        <div className="flex items-center gap-2 text-[11px] bg-white/8 rounded-2xl p-3">
          <div className="flex flex-col items-center">
            <Store className="w-4 h-4 text-[#A8E64C]" />
            <div className="h-5 w-0.5 bg-[#A8E64C]/50 my-0.5" />
            <Home className="w-4 h-4 text-[#FFB84D]" />
          </div>
          <div className="flex-1 space-y-2.5 min-w-0">
            <div className="truncate font-bold">{storeName || 'Assigned Dark Store'}</div>
            <div className="truncate text-white/75">{customerAddress || 'Accept an order to view drop location'}</div>
          </div>
        </div>

        {riderLocation && (
          <div className="text-[10px] font-mono text-white/65 flex items-center gap-1.5">
            <MapPin className="w-3 h-3 text-[#A8E64C]" />
            {riderLocation.lat.toFixed(5)}, {riderLocation.lng.toFixed(5)}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <Button size="xs" variant="secondary" loading={sharingGps} onClick={onShareGps}>
            <Navigation className="w-3.5 h-3.5" /> Update Live GPS
          </Button>
          {mapsUrl ? (
            <a href={mapsUrl} target="_blank" rel="noreferrer" className="block">
              <Button size="xs" variant="outline" className="w-full !bg-white/10 !text-white !border-white/25">
                Open Maps →
              </Button>
            </a>
          ) : (
            <Button size="xs" variant="outline" disabled className="!bg-white/5 !text-white/40 !border-white/15">
              No Active Route
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
