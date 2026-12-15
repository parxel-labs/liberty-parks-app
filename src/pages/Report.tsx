import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Send, CheckCircle, Wrench, AlertTriangle, Trash2, XCircle, Lightbulb, HelpCircle, Camera, Image as ImageIcon } from 'lucide-react';
import { Layout } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { reportCategories } from '@/data/parkData';
import { supabase } from '@/supabase-client';
import { useAuth } from '@/contexts/useAuth';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { EditableText } from '@/components/editor/EditableText';


const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const TARGET_PHOTO_BYTES = 1024 * 1024;
const MAX_PHOTO_EDGE = 1600;

const PHOTO_TYPES: Record<string, string> = {
  'image/jpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
  'image/heic': 'image/heic',
  'image/heif': 'image/heic',
};

function photoMime(file: File): string {
  const fromType = PHOTO_TYPES[file.type.toLowerCase()];
  if (fromType) return fromType;
  const name = file.name.toLowerCase();
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.webp')) return 'image/webp';
  if (name.endsWith('.heic') || name.endsWith('.heif')) return 'image/heic';
  return '';
}

async function prepareReportImage(file: File): Promise<File> {
  const mime = photoMime(file);
  if (!mime) {
    throw new Error('Use a JPEG, PNG, WebP, or HEIC photo.');
  }

  let bitmap: ImageBitmap | null;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    bitmap = null;
  }

  if (!bitmap) {
    if (file.size > MAX_PHOTO_BYTES) {
      throw new Error('This photo is over 10 MB and could not be reduced. Choose a smaller photo.');
    }
    if (mime === 'image/heic' && (file.type.toLowerCase() === 'image/heic' || file.name.toLowerCase().endsWith('.heic'))) {
      return file;
    }
    throw new Error('This photo could not be read. Use a JPEG, PNG, WebP, or HEIC photo under 10 MB.');
  }

  const longSide = Math.max(bitmap.width, bitmap.height);
  if (longSide <= MAX_PHOTO_EDGE && file.size <= TARGET_PHOTO_BYTES && mime !== 'image/heic') {
    bitmap.close();
    return file;
  }

  const scale = Math.min(1, MAX_PHOTO_EDGE / longSide);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    throw new Error('This photo could not be prepared for upload.');
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  let blob: Blob | null = null;
  for (const quality of [0.8, 0.65, 0.5]) {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= TARGET_PHOTO_BYTES) break;
  }

  if (!blob || blob.size > MAX_PHOTO_BYTES) {
    throw new Error('This photo is still over 10 MB after reducing it. Choose a smaller photo.');
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
}

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  Wrench,
  AlertTriangle,
  Trash2,
  XCircle,
  Lightbulb,
  HelpCircle,
};


interface Report {
  id: string;
  created_at: string;
  brief_description: string;
  detailed_description: string;
  type_of_issue: 'maintenance' | 'safety' | 'cleanliness' | 'equipment' | 'lighting' | 'other';
  park_id: string;
  email: string | null;
  image_url?: string | null;
  status: 'pending' | 'dismissed' | 'in_progress' | 'resolved';
}

const statusColors: Record<Report['status'], string> = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  dismissed: 'bg-red-100 text-red-800 border-red-300',
  in_progress: 'bg-purple-100 text-purple-800 border-purple-300',
  resolved: 'bg-green-100 text-green-800 border-green-300',
};

export default function ReportPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [parksMap, setParksMap] = useState<Record<string, string>>({});
  const [parksList, setParksList] = useState<{ id: string; park_name: string }[]>([]);
  const [formData, setFormData] = useState({
    park: '',
    category: '',
    title: '',
    description: '',
    email: '',
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const fetchReports = useCallback(async () => {
    if (!supabase) return;
    console.time('fetchReports'); // Start timer

    const { data, error } = await supabase
      .from('reports')
      .select('*')
      .eq('status', 'in_progress')
      .order('created_at', { ascending: false });

    console.timeEnd('fetchReports'); // End timer

    if (error) {
      toast({
        title: 'Error',
        description: 'Failed to load reports.',
        variant: 'destructive',
      });
      console.error('Error fetching reports:', error);
      return;
    }

    console.log('Fetched reports:', data?.length || 0, 'records');
    setReports(data as Report[]);
    setIsLoading(false);
  }, [toast]);


  const fetchParks = useCallback(async () => {
    console.time('fetchParks'); // Start timer
    const { data, error } = await supabase
      .from('parks')
      .select('id, park_name');

    if (error || !data) {
      console.timeEnd('fetchParks'); // End timer even on error
      console.error('Error fetching parks:', error);
      return;
    }

    console.timeEnd('fetchParks'); // End timer
    console.log('Fetched parks:', data.length, 'records');

    // Store live array for Select dropdown
    setParksList(data);

    // Map UUID -> park_name for handleSubmit & getParkName
    const map: Record<string, string> = {};
    data.forEach((park) => {
      map[park.id] = park.park_name;
    });
    setParksMap(map);
  }, []);


  useEffect(() => {
    fetchParks();
    fetchReports();
  }, [fetchParks, fetchReports]);


const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!supabase) return;

  if (!formData.park || !formData.category || !formData.title || !formData.description) {
    toast({
      title: 'Missing Information',
      description: `Please fill in all required fields. Current park value: "${formData.park}"`,
      variant: 'destructive',
    });
    return;
  }

  // Find the UUID for the selected park
  const selectedParkId = Object.entries(parksMap).find(
    ([id, name]) => name === formData.park
  )?.[0];

  if (!selectedParkId) {
    toast({
      title: 'Selected Park Not Found',
      description: `The park you selected ("${formData.park}") could not be found in the database.`,
      variant: 'destructive',
    });
    return;
  }

  let submitted = false;

  try {
    setIsUploading(true);
    setPhotoError(null);
    let imageUrl = null;

    if (imageFile) {
      const mime = photoMime(imageFile);
      if (!mime || imageFile.size > MAX_PHOTO_BYTES) {
        setPhotoError('Use a JPEG, PNG, WebP, or HEIC photo under 10 MB.');
        return;
      }

      const fileExt = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
      const fileName = `${Math.random().toString(36).substring(2, 15)}_${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('report-images')
        .upload(fileName, imageFile, { contentType: mime });

      if (uploadError) {
        setPhotoError(uploadError.message || 'The photo could not be uploaded.');
        toast({
          title: 'Image Upload Failed',
          description: uploadError.message,
          variant: 'destructive',
        });
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from('report-images')
        .getPublicUrl(fileName);

      imageUrl = publicUrlData.publicUrl;
    }

    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/submit-report`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          park_id: selectedParkId,
          type_of_issue: formData.category,
          brief_description: formData.title,
          detailed_description: formData.description,
          email: formData.email || null,
          image_url: imageUrl,
        }),
      }
    );

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const message = data.error || "Failed to submit report";
      setPhotoError(message);
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
      return;
    }

    submitted = true;
  } catch {
    setPhotoError('Failed to submit report');
    toast({
      title: "Error",
      description: "Failed to submit report",
      variant: "destructive",
    });
  } finally {
    setIsUploading(false);
  }

  if (!submitted) return;

  toast({
    title: 'Report Submitted',
    description: 'Thank you for helping improve our parks.',
  });

  setIsSubmitted(true);
  setImageFile(null);
  setPhotoError(null);
  fetchReports();
};



  const handleReset = () => {
    setIsSubmitted(false);
    setSelectedCategory('');
    setImageFile(null);
    setPhotoError(null);
    setFormData({
      park: '',
      category: '',
      title: '',
      description: '',
      email: '',
    });
  };


  if (isSubmitted) {
    return (
      <Layout>
        <div className="container py-16">
          <div className="mx-auto max-w-md text-center">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/20">
              <CheckCircle className="h-10 w-10 text-primary" />
            </div>
            <h1 className="mb-4 text-3xl font-bold text-foreground">
              <EditableText id="report.submitted.title" fallback="Report Submitted!" />
            </h1>
            <p className="mb-8 text-muted-foreground">
              <EditableText id="report.submitted.text" fallback="Thank you for helping us maintain Liberty Township parks. Our team will review your report and take appropriate action." multiline />
            </p>
            <Button onClick={handleReset}><EditableText id="report.submitted.again" fallback="Submit Another Report" /></Button>
          </div>
        </div>
      </Layout>
    );
  }


  const getParkName = (parkId: string) =>
    parksMap[parkId] ?? 'Unknown Park';


  return (
    <Layout>
      <div className="container py-8">
        {/* Page Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <EditableText id="report.title" as="h1" fallback="Report an Issue" className="block text-3xl font-bold text-foreground md:text-4xl mb-2" />
            <EditableText
              id="report.intro"
              as="p"
              multiline
              fallback="Help us keep our parks safe and beautiful by reporting maintenance issues."
              className="text-muted-foreground"
            />
          </div>
          {isAdmin && (
            <Button variant="outline" onClick={() => navigate('/admin/reports')}>
              Manage reports
            </Button>
          )}
        </div>


        <div className="grid gap-8 lg:grid-cols-3">
          {/* Category Selection */}
          <div className="space-y-4">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              <EditableText id="report.category-title" fallback="What type of issue?" />
            </h2>
            <div className="grid gap-2">
              {reportCategories.map((category) => {
                const Icon = iconMap[category.icon] || HelpCircle;
                return (
                  <button
                    key={category.id}
                    onClick={() => {
                      setSelectedCategory(category.id);
                      setFormData((prev) => ({ ...prev, category: category.id }));
                    }}
                    className={cn(
                      'flex items-center gap-3 p-4 rounded-xl border transition-all text-left',
                      selectedCategory === category.id
                        ? 'border-primary bg-primary/5 shadow-xs'
                        : 'border-border bg-card hover:border-primary/30'
                    )}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <span className="font-medium text-foreground"><EditableText id={`report.category.${category.id}`} fallback={category.name} /></span>
                  </button>
                );
              })}
            </div>
          </div>


          {/* Report Form */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle><EditableText id="report.details.title" fallback="Report Details" /></CardTitle>
                <CardDescription>
                  <EditableText id="report.details.intro" fallback="Please provide as much detail as possible to help us address the issue." multiline />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  {/* Park Selection */}
                  <div className="space-y-2">
                    <Label htmlFor="park"><EditableText id="report.field.park" fallback="Which park?" /></Label>
                    <Select
                      value={formData.park}
                      onValueChange={(value) => setFormData((prev) => ({ ...prev, park: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={parksList.length ? 'Select a park' : 'Loading...'} />
                      </SelectTrigger>
                      <SelectContent>
                        {parksList.map((park) => (
                          <SelectItem key={park.id} value={park.park_name}>
                            {park.park_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>


                  {/* Issue Title */}
                  <div className="space-y-2">
                    <Label htmlFor="title"><EditableText id="report.field.title" fallback="Brief description" /></Label>
                    <Input
                      id="title"
                      placeholder="e.g., Broken swing on playground"
                      value={formData.title}
                      maxLength={200}
                      onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                      required
                    />
                  </div>


                  {/* Detailed Description */}
                  <div className="space-y-2">
                    <Label htmlFor="description"><EditableText id="report.field.description" fallback="Detailed description" /></Label>
                    <Textarea
                      id="description"
                      placeholder="Please describe the issue in detail, including the exact location if possible..."
                      rows={4}
                      value={formData.description}
                      maxLength={5000}
                      onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                      required
                    />
                  </div>


                  {/* Photo Upload */}
                  <div className="space-y-2">
                    <Label><EditableText id="report.field.photo" fallback="Attach a Photo (optional)" /></Label>
                    <div className="flex items-center gap-4">
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full flex-1 gap-2"
                        onClick={() => document.getElementById('photo-upload')?.click()}
                      >
                        <Camera className="h-4 w-4" />
                        {imageFile ? 'Change Photo' : 'Take or Upload Photo'}
                      </Button>
                      <input
                        id="photo-upload"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,.jpg,.jpeg,.png,.webp,.heic"
                        capture="environment"
                        className="hidden"
                        onChange={async (event) => {
                          const selected = event.target.files?.[0];
                          event.target.value = '';
                          if (!selected) return;
                          setPhotoError(null);
                          try {
                            setImageFile(await prepareReportImage(selected));
                          } catch (error) {
                            setImageFile(null);
                            setPhotoError(error instanceof Error ? error.message : 'This photo could not be used.');
                          }
                        }}
                      />
                    </div>
                    {photoError && (
                      <p role="alert" className="text-sm text-destructive">{photoError}</p>
                    )}
                    {imageFile && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
                        <ImageIcon className="h-4 w-4" />
                        <span className="truncate">{imageFile.name}</span>
                        <Button 
                          type="button" 
                          variant="ghost" 
                          size="sm" 
                          className="h-auto p-1 ml-auto text-destructive hover:text-destructive/90 hover:bg-destructive/10"
                          onClick={() => setImageFile(null)}
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Email (optional) */}
                  <div className="space-y-2">
                    <Label htmlFor="email"><EditableText id="report.field.email" fallback="Email (optional)" /></Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="your@email.com"
                      value={formData.email}
                      maxLength={254}
                      onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                    />
                    <p className="text-xs text-muted-foreground">
                      <EditableText id="report.field.email-help" fallback="Provide your email if you'd like updates on your report." />
                    </p>
                  </div>


                  <Button type="submit" className="w-full gap-2" disabled={!selectedCategory || !formData.park || isUploading}>
                    <Send className="h-4 w-4" />
                    {isUploading ? 'Uploading & Submitting...' : <EditableText id="report.submit" fallback="Submit Report" />}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>


        {/* Recent Reports Section */}
        <div className="mt-12">
          <h2 className="text-2xl font-bold text-foreground mb-6"><EditableText id="report.recent-title" fallback="Recent Reports" /></h2>
          {!isLoading && reports.length === 0 && (
            <p className="text-sm text-muted-foreground"><EditableText id="report.none-open" fallback="No open reports right now." /></p>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {reports.map((report) => {
              const Icon = (() => {
                const category = reportCategories.find(c => c.id === report.type_of_issue);
                return category ? iconMap[category.icon] : HelpCircle;
              })();



              return (
                <Card key={report.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-4">
                    <div className="flex items-start gap-3 mb-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <Icon className="h-5 w-5 text-primary" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-medium text-foreground">{report.brief_description}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">{getParkName(report.park_id)}</p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3 line-clamp-2">{report.detailed_description}</p>
                    {report.image_url && (
                      <div className="mb-3 relative h-32 w-full overflow-hidden rounded-md border">
                        <img 
                          src={report.image_url} 
                          alt="Report attachment" 
                          className="object-cover w-full h-full"
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <Badge className={cn('text-xs', statusColors[report.status])}>
                        {report.status === 'in_progress' ? 'In progress' : report.status.charAt(0).toUpperCase() + report.status.slice(1)}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {format(new Date(report.created_at), 'MMM d')}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </Layout>
  );
}

