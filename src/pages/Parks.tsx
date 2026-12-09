import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Trees, MapPin, X, ExternalLink, Star } from "lucide-react";
import { useState, useEffect } from "react";
import { amenityInfo, groupAmenitiesByType, getAmenityListLabel, SHELTER_RESERVATION_URL, parkHasReservableShelters } from "@/data/parkData";
import { useSearchParams } from "react-router";
import {
    Dialog,
    DialogContent,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { EditableText, EditableField } from '@/components/editor/EditableText';
import { EditableImage } from '@/components/editor/EditableImage';
import { useParks, PARKS_CONTENT_KEY } from '@/data/useParks';
import { useSiteContent } from '@/contexts/useSiteContent';
import { useParkReviews } from '@/components/reviews/useParkReviews';
import { ParkReviews } from '@/components/reviews/ParkReviews';
import { PendingReviews } from '@/components/reviews/PendingReviews';
import { Stars } from '@/components/reviews/StarRating';

const Parks = () => {
    const { parks: allParks, updatePark } = useParks();
    const { hasDraft, get } = useSiteContent();
    const parksChanged = hasDraft(PARKS_CONTENT_KEY);
    const [selectedParkId, setSelectedParkId] = useState<string | null>(null);
    const [jumpToReviews, setJumpToReviews] = useState(false);
    const selectedPark = allParks.find((p) => p.id === selectedParkId) ?? null;
    const [searchParams] = useSearchParams();
    const reviews = useParkReviews();
    const parkName = (id: string) => allParks.find((p) => p.id === id)?.name ?? id;

    useEffect(() => {
        const parkId = searchParams.get('park');
        if (parkId) setSelectedParkId(parkId);
    }, [searchParams]);

    const openParkDetails = (park: { id: string }, toReviews = false) => {
        setJumpToReviews(toReviews);
        setSelectedParkId(park.id);
    };

    const closeParkDetails = () => {
        setSelectedParkId(null);
        setJumpToReviews(false);
    };

    /** Saves one text field of a park in the parks data. */
    const parkField = (id: string, field: 'name' | 'address' | 'description') => async (text: string) => {
        if (field === 'name' && !text) return false;
        return updatePark(id, (p) => ({ ...p, [field]: text }));
    };

    return (
        <div className="min-h-screen bg-background">
            <Header />
            <main>
                <section className="py-16 md:py-24 bg-background">
                    <div className="container mx-auto px-4">
                        {/* Section Header */}
                        <div className="text-center max-w-2xl mx-auto mb-12">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium mb-4">
                                <Trees className="w-4 h-4" />
                                All Parks
                            </div>
                            <EditableText id="parks.title" as="h2" fallback="Our Parks" className="block mb-4 text-3xl font-bold text-foreground md:text-4xl" />
                            <EditableText id="parks.intro" as="p" multiline fallback="Explore all parks in Liberty Township and find your next outdoor destination." className="text-muted-foreground text-lg" />
                        </div>

                        <PendingReviews api={reviews} parkName={parkName} />

                        {/* Parks Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {allParks.map((park) => (
                                <Card
                                    key={park.id}
                                    className="overflow-hidden group cursor-pointer hover:shadow-lg transition-all duration-300 flex flex-col h-full"
                                    onClick={() => openParkDetails(park)}
                                >
                                    {/* Image */}
                                    <div className="relative h-48 overflow-hidden">
                                        <EditableImage
                                            id={`park.${park.id}.image`}
                                            fallbackSrc={park.image ?? ''}
                                            alt={park.name}
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                            buttonClassName="top-3 right-3"
                                            placeholder={
                                                <div className="w-full h-full bg-muted flex items-center justify-center">
                                                    <Trees className="w-12 h-12 text-muted-foreground/50" />
                                                </div>
                                            }
                                        />
                                        <div className="absolute inset-0 bg-linear-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                                    </div>

                                    {/* Content */}
                                    <CardContent className="p-6 flex flex-col grow">
                                        <EditableField as="h3" value={park.name} changed={parksChanged} onSave={parkField(park.id, 'name')} className="mb-2 block font-heading text-xl font-semibold text-foreground" />
                                        {reviews.summaries[park.id] && (
                                            <div className="mb-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                                                <Stars rating={reviews.summaries[park.id].average} />
                                                <span className="font-medium text-foreground">{reviews.summaries[park.id].average.toFixed(1)}</span>
                                                <span>({reviews.summaries[park.id].count})</span>
                                            </div>
                                        )}
                                        <div className="flex items-start gap-2 text-muted-foreground text-sm mb-4">
                                            <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
                                            <EditableField value={park.address} changed={parksChanged} onSave={parkField(park.id, 'address')} allowEmpty />
                                        </div>

                                        <EditableField as="p" multiline allowEmpty value={park.description} changed={parksChanged} onSave={parkField(park.id, 'description')} className="text-muted-foreground text-sm line-clamp-3 mb-4 grow" />

                                        <div className="flex flex-col gap-2 mt-auto">
                                            <Button className="w-full">
                                                <EditableText id="parks.learn-more" fallback="Learn More" />
                                            </Button>
                                            <Button
                                                variant="outline"
                                                className="w-full"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    openParkDetails(park, true);
                                                }}
                                            >
                                                <Star className="w-4 h-4 mr-2" />
                                                <EditableText id="parks.leave-review" fallback="Leave a Review" />
                                            </Button>
                                            {parkHasReservableShelters(park) && (
                                                <Button
                                                    variant="outline"
                                                    className="w-full"
                                                    asChild
                                                >
                                                    <a
                                                        href={SHELTER_RESERVATION_URL}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={(e) => e.stopPropagation()}
                                                    >
                                                        <EditableText id="parks.reserve-shelter" fallback="Reserve a Shelter" />
                                                        <ExternalLink className="w-4 h-4 ml-2" />
                                                    </a>
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Park Details Modal */}
                <Dialog open={!!selectedPark} onOpenChange={(open) => !open && closeParkDetails()}>
                    <DialogContent className="max-w-3xl overflow-y-auto max-h-[90vh] p-0 gap-0">
                        {selectedPark && (
                            <>
                                {/* Modal Header Image */}
                                <div className="relative h-64 md:h-80 w-full overflow-hidden bg-muted">
                                    <EditableImage
                                        id={`park.${selectedPark.id}.image`}
                                        fallbackSrc={selectedPark.image ?? ''}
                                        alt={selectedPark.name}
                                        className="w-full h-full object-cover"
                                        buttonClassName="top-4 left-4"
                                    />
                                    <div className="absolute inset-0 bg-linear-to-t from-background/90 to-transparent" />
                                    <button
                                        onClick={closeParkDetails}
                                        className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/70 text-white rounded-full transition-colors z-10"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                    <div className="absolute bottom-6 left-6 right-6">
                                        <EditableField as="h2" value={selectedPark.name} changed={parksChanged} onSave={parkField(selectedPark.id, 'name')} className="block text-3xl md:text-4xl font-bold text-foreground font-heading mb-2" />
                                        <div className="flex items-center gap-2 text-foreground/80">
                                            <MapPin className="w-4 h-4" />
                                            <EditableField value={selectedPark.address} changed={parksChanged} onSave={parkField(selectedPark.id, 'address')} allowEmpty className="text-sm md:text-base" />
                                        </div>
                                    </div>
                                </div>

                                <div className="p-6 md:p-8 space-y-8">
                                    {/* Description */}
                                    <div>
                                        <EditableText id="parks.details.about" as="h3" fallback="About" className="block text-xl font-semibold mb-3" />
                                        <EditableField as="p" multiline allowEmpty value={selectedPark.description} changed={parksChanged} onSave={parkField(selectedPark.id, 'description')} className="text-muted-foreground leading-relaxed text-lg" />
                                    </div>

                                    {/* Amenities */}
                                    <div>
                                        <EditableText id="parks.details.amenities" as="h3" fallback="Amenities" className="block text-xl font-semibold mb-4" />
                                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                            {groupAmenitiesByType(selectedPark.amenities).map(item => {
                                                const info = amenityInfo[item.type];
                                                return (
                                                    <div key={item.type} className="flex flex-col items-center justify-center p-3 rounded-xl bg-secondary/50 border border-secondary text-center gap-2">
                                                        <span className="text-sm font-medium text-foreground">{getAmenityListLabel(item, { label: get(`amenity-type.${item.type}`, info?.label || item.type) })}</span>
                                                        <Badge variant="outline" className="text-xs"><EditableText id={`amenity-type.${item.type}`} fallback={info?.label || item.type} /></Badge>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>

                                    {/* Shelter Reservation */}
                                    {parkHasReservableShelters(selectedPark) && (
                                        <div>
                                            <EditableText id="parks.details.reserve-title" as="h3" fallback="Reserve a Shelter" className="block text-xl font-semibold mb-3" />
                                            <EditableText
                                                id="parks.details.reserve-text"
                                                as="p"
                                                multiline
                                                fallback="Book a picnic shelter at {park} through Liberty Township's online reservation system."
                                                tokens={{ park: selectedPark.name }}
                                                className="text-muted-foreground mb-4"
                                            />
                                            <Button asChild>
                                                <a
                                                    href={SHELTER_RESERVATION_URL}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    <EditableText id="parks.reserve-shelter" fallback="Reserve a Shelter" />
                                                    <ExternalLink className="w-4 h-4 ml-2" />
                                                </a>
                                            </Button>
                                        </div>
                                    )}

                                    <ParkReviews parkId={selectedPark.id} parkName={selectedPark.name} api={reviews} scrollIntoView={jumpToReviews} />
                                </div>
                            </>
                        )}
                    </DialogContent>
                </Dialog>
            </main>
            <Footer />
        </div>
    );
};

export default Parks;
