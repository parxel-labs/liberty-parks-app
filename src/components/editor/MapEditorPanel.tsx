import { useState } from 'react';
import { Crosshair, MapPin, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { amenityInfo, type Amenity, type Park } from '@/data/parkData';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

type LatLng = { lat: number; lng: number };

const round = (n: number) => Math.round(n * 1e6) / 1e6;
const typeOptions = Object.entries(amenityInfo).sort((a, b) => a[1].label.localeCompare(b[1].label));

function uniqueId(base: string) {
  return `${base}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A text input that saves when it loses focus or Enter is pressed. */
function CommitInput({
  id,
  value,
  onCommit,
  multiline = false,
  placeholder,
}: {
  id: string;
  value: string;
  onCommit: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  // Remounted (via key) when the saved value changes, so this starts fresh.
  const [draft, setDraft] = useState(value);
  const commit = () => {
    const next = draft.trim();
    if (next !== value) onCommit(next);
  };
  const props = {
    id,
    value: draft,
    placeholder,
    onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: commit,
  };
  return multiline ? (
    <Textarea {...props} rows={4} />
  ) : (
    <Input {...props} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
  );
}

interface MapEditorPanelProps {
  park: Park;
  parks: Park[];
  selectedPinId: string | null;
  onSelectPin: (id: string | null) => void;
  onSelectPark: (id: string) => void;
  saveParks: (parks: Park[]) => Promise<boolean>;
  /** The map's current center and zoom, for placing new pins and parks. */
  getView: () => { center: LatLng; zoom: number } | null;
}

/** Edit a park's details and its map pins. Shown under the map while editing. */
export function MapEditorPanel({ park, parks, selectedPinId, onSelectPin, onSelectPark, saveParks, getView }: MapEditorPanelProps) {
  const { toast } = useToast();
  const [newPinType, setNewPinType] = useState<Amenity['type']>('bench');
  const [confirmDeletePark, setConfirmDeletePark] = useState(false);
  const pin = park.amenities.find((a) => a.id === selectedPinId) ?? null;

  const save = async (next: Park[]) => {
    const ok = await saveParks(next);
    if (!ok) toast({ title: 'Could not save', description: 'Check your connection and try again.', variant: 'destructive' });
    return ok;
  };

  const updatePark = (change: Partial<Park>) => save(parks.map((p) => (p.id === park.id ? { ...p, ...change } : p)));

  const updatePin = (change: Partial<Amenity>) =>
    updatePark({ amenities: park.amenities.map((a) => (a.id === pin?.id ? { ...a, ...change } : a)) });

  const addPin = async () => {
    const view = getView();
    const at = view?.center ?? park.coordinates;
    const id = uniqueId(`${park.id}-${newPinType}`);
    const amenity: Amenity = {
      id,
      type: newPinType,
      name: amenityInfo[newPinType]?.label ?? 'New pin',
      coordinates: { lat: round(at.lat), lng: round(at.lng) },
    };
    if (await updatePark({ amenities: [...park.amenities, amenity] })) {
      onSelectPin(id);
      toast({ title: 'Pin added', description: 'It is in the middle of the map. Drag it into place.' });
    }
  };

  const deletePin = async () => {
    if (!pin) return;
    if (await updatePark({ amenities: park.amenities.filter((a) => a.id !== pin.id) })) onSelectPin(null);
  };

  const setCenterFromMap = () => {
    const view = getView();
    if (!view) return;
    void updatePark({
      coordinates: { lat: round(view.center.lat), lng: round(view.center.lng) },
      zoom: Math.round(view.zoom * 10) / 10,
    });
    toast({ title: 'Park view saved', description: 'The map will open on this view for this park.' });
  };

  const addPark = async () => {
    const view = getView();
    const center = view?.center ?? park.coordinates;
    const id = uniqueId('park');
    const newPark: Park = {
      id,
      name: 'New Park',
      description: '',
      address: '',
      coordinates: { lat: round(center.lat), lng: round(center.lng) },
      zoom: view ? Math.round(view.zoom * 10) / 10 : 16,
      amenities: [],
    };
    if (await save([...parks, newPark])) {
      onSelectPark(id);
      toast({ title: 'Park added', description: 'Give it a name and add pins.' });
    }
  };

  const deletePark = async () => {
    const remaining = parks.filter((p) => p.id !== park.id);
    if (!remaining.length) return;
    if (await save(remaining)) onSelectPark(remaining[0].id);
  };

  return (
    <Card className="border-sky-500/50 border-2 border-dashed">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Map editor</CardTitle>
        <CardDescription>
          Drag pins on the map to move them. Click a pin to edit it. Changes go into your unpublished changes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Park details */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Park details</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="park-name">Name</Label>
              <CommitInput
                key={`name-${park.id}-${park.name}`}
                id="park-name"
                value={park.name}
                onCommit={(name) => (name ? void updatePark({ name }) : toast({ title: 'A park needs a name', variant: 'destructive' }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="park-address">Address</Label>
              <CommitInput key={`address-${park.id}-${park.address}`} id="park-address" value={park.address} onCommit={(address) => void updatePark({ address })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="park-description">Description</Label>
            <CommitInput
              key={`description-${park.id}-${park.description}`}
              id="park-description"
              multiline
              value={park.description}
              onCommit={(description) => void updatePark({ description })}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={setCenterFromMap}>
              <Crosshair className="h-4 w-4" />
              Use current map view for this park
            </Button>
            <Button size="sm" variant="outline" onClick={addPark}>
              <Plus className="h-4 w-4" />
              Add a park here
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={parks.length <= 1}
              onClick={() => setConfirmDeletePark(true)}
            >
              <Trash2 className="h-4 w-4" />
              Delete park
            </Button>
          </div>
        </section>

        {/* Pins */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Pins ({park.amenities.length})</h3>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label>New pin type</Label>
              <Select value={newPinType} onValueChange={(v) => setNewPinType(v as Amenity['type'])}>
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {typeOptions.map(([type, info]) => (
                    <SelectItem key={type} value={type}>
                      {info.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" onClick={addPin}>
              <Plus className="h-4 w-4" />
              Add pin
            </Button>
          </div>

          {pin ? (
            <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Selected pin</p>
                <Button size="sm" variant="ghost" onClick={() => onSelectPin(null)}>
                  Done
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pin-name">Name</Label>
                  <CommitInput key={`pin-${pin.id}-${pin.name}`} id="pin-name" value={pin.name} onCommit={(name) => void updatePin({ name })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Type</Label>
                  <Select value={pin.type} onValueChange={(v) => void updatePin({ type: v as Amenity['type'] })}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {typeOptions.map(([type, info]) => (
                        <SelectItem key={type} value={type}>
                          {info.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {pin.coordinates.lat.toFixed(6)}, {pin.coordinates.lng.toFixed(6)}
                </p>
                <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={deletePin}>
                  <Trash2 className="h-4 w-4" />
                  Delete pin
                </Button>
              </div>
            </div>
          ) : (
            <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
              {park.amenities.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => onSelectPin(a.id)}
                    className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted')}
                  >
                    <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 truncate">{a.name || '(no name)'}</span>
                    <span className="text-xs text-muted-foreground">{amenityInfo[a.type]?.label}</span>
                  </button>
                </li>
              ))}
              {park.amenities.length === 0 && (
                <li className="px-3 py-4 text-center text-sm text-muted-foreground">No pins yet.</li>
              )}
            </ul>
          )}
        </section>
      </CardContent>

      <AlertDialog open={confirmDeletePark} onOpenChange={setConfirmDeletePark}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {park.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The park and its {park.amenities.length} pins are removed from the map and the Parks page once you
              publish. Until then you can discard it, and after publishing you can undo it from History.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={deletePark}>Delete park</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
