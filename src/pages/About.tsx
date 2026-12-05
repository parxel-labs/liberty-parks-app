import { TreePine, Users, Calendar, Award, Heart, MapPin } from 'lucide-react';
import { Layout } from '@/components/layout';
import { SITE_BUILDER_CONTACTS, TOWNSHIP_ADMINISTRATION_EMAIL } from '@/config/contacts';
import { Card, CardContent } from '@/components/ui/card';
import { EditableText } from '@/components/editor/EditableText';
import { EditableImage } from '@/components/editor/EditableImage';
import { EditableSections } from '@/components/editor/EditableSections';
import boysRunning from "@/assets/boys-running.jpg";
import everyKidsPlayground from "@/assets/every-kids-playground.jpg";
import libertyParkSign from "@/assets/liberty-park-sign.jpg";
import patriot5k from "@/assets/patriot-5k.png";

const MISSION_TEXT = `Liberty Township Parks is committed to creating and maintaining vibrant outdoor spaces that bring our community together. We believe every resident deserves access to quality parks, trails, and recreational facilities.

Our team works year-round to ensure our parks are safe, clean, and welcoming for families, athletes, nature enthusiasts, and everyone in between.

Through community engagement and thoughtful planning, we continuously improve our parks based on resident feedback and evolving needs.`;

const stats = [
  { icon: TreePine, value: '8', label: 'Community Parks' },
  { icon: Users, value: '35,000+', label: 'Residents Served' },
  { icon: Calendar, value: '100+', label: 'Annual Events' },
  { icon: Award, value: '50+', label: 'Years of Service' },
];

const parkHighlights = [
  {
    name: 'Liberty Park',
    description: 'Our flagship community park with sports fields, playgrounds, and a beautiful amphitheater.',
    features: ['Soccer Fields', 'Playground', 'Walking Trails', 'Amphitheater'],
  },
  {
    name: 'Havener Park',
    description: 'A serene natural escape perfect for picnics, fishing, and enjoying wildlife.',
    features: ['Lake Access', 'Picnic Areas', 'Nature Trails', 'Bird Watching'],
  },
  {
    name: 'Hyatts Park',
    description: 'A dedicated off-leash dog park with separate areas for large and small dogs.',
    features: ['Large Dog Area', 'Small Dog Area', 'Water Stations', 'Shaded Seating'],
  },
  {
    name: 'South Liberty Park',
    description: 'This 51 acre soccer park also includes an open trail connecting to Downtown Powell and the YMCA, which is home to the new public Blue Jackets Foundation Outdoor Street Hockey Rink.',
    features: ['Soccer Fields', 'Cricket Pitch', 'YMCA Rec Center'],
  },
];

export default function AboutPage() {
  return (
    <Layout>
      <EditableSections
        page="about"
        sections={[
          {
            id: 'hero',
            label: 'Intro',
            element: (
            <section className="relative bg-linear-to-b from-primary/5 to-background py-16 md:py-24">
              <div className="container">
                <div className="mx-auto max-w-3xl text-center">
                  <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-4 py-1.5 text-sm text-primary">
                    <Heart className="h-4 w-4" />
                    <EditableText id="about.hero.badge" fallback="Serving Our Community" />
                  </div>
                  <EditableText id="about.hero.title" as="h1" fallback="About Liberty Township's Parks" className="mb-6 block text-4xl font-bold text-foreground md:text-5xl" />
                  <EditableText
                    id="about.hero.intro"
                    as="p"
                    multiline
                    fallback="For decades, we've been dedicated to providing beautiful, safe, and accessible parks for the residents of Liberty Township and Powell, Ohio. Our mission is to enhance the quality of life in our community through exceptional outdoor spaces."
                    className="text-lg text-muted-foreground"
                  />
                  <p className="mt-6 text-sm text-muted-foreground">
                    This app is a student project built by two Olentangy Liberty High School students and backed by the Liberty Township trustees.
                  </p>
                </div>
              </div>
            </section>
            ),
          },
          {
            id: 'stats',
            label: 'Numbers',
            element: (
            <section className="py-12 border-b border-border">
              <div className="container">
                <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
                  {stats.map((stat, i) => (
                    <div key={stat.label} className="text-center">
                      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10">
                        <stat.icon className="h-7 w-7 text-primary" />
                      </div>
                      <EditableText id={`about.stats.${i + 1}.value`} as="div" fallback={stat.value} className="text-2xl font-bold text-foreground md:text-3xl" />
                      <EditableText id={`about.stats.${i + 1}.label`} as="div" fallback={stat.label} className="text-sm text-muted-foreground" />
                    </div>
                  ))}
                </div>
              </div>
            </section>
            ),
          },
          {
            id: 'mission',
            label: 'Mission',
            element: (
            <section className="py-16 md:py-24">
              <div className="container">
                <div className="grid gap-12 md:grid-cols-2 md:items-center">
                  <div>
                    <EditableText id="about.mission.title" as="h2" fallback="Our Mission" className="mb-6 block text-3xl font-bold text-foreground md:text-4xl" />
                    <EditableText
                      id="about.mission.body"
                      as="div"
                      multiline
                      fallback={MISSION_TEXT}
                      className="text-muted-foreground"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-4">
                      <div className="relative aspect-square rounded-2xl overflow-hidden">
                        <EditableImage
                          id="about.mission.photo-boys-running"
                          fallbackSrc={boysRunning}
                          alt="Boys running in Liberty Park"
                          className="w-full h-full object-cover"
                          buttonClassName="bottom-3 left-3"
                        />
                      </div>
                      <div className="relative aspect-4/3 rounded-2xl overflow-hidden">
                        <EditableImage
                          id="about.mission.photo-playground"
                          fallbackSrc={everyKidsPlayground}
                          alt="Every Kids Playground"
                          className="w-full h-full object-cover"
                          buttonClassName="bottom-3 left-3"
                        />
                      </div>
                    </div>
                    <div className="space-y-4 pt-8">
                      <div className="relative aspect-4/3 rounded-2xl overflow-hidden">
                        <EditableImage
                          id="about.mission.photo-park-sign"
                          fallbackSrc={libertyParkSign}
                          alt="Liberty Park Sign"
                          className="w-full h-full object-cover"
                          buttonClassName="bottom-3 left-3"
                        />
                      </div>
                      <div className="relative aspect-square rounded-2xl overflow-hidden">
                        <EditableImage
                          id="about.mission.photo-patriot-5k"
                          fallbackSrc={patriot5k}
                          alt="Patriot 5K Event"
                          className="w-full h-full object-cover"
                          buttonClassName="bottom-3 left-3"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
            ),
          },
          {
            id: 'contact',
            label: 'Contact',
            element: (
            <section className="py-16 md:py-24">
              <div className="container">
                <div className="mx-auto max-w-2xl text-center">
                  <EditableText id="about.contact.title" as="h2" fallback="Get in Touch" className="mb-4 block text-3xl font-bold text-foreground md:text-4xl" />
                  <EditableText
                    id="about.contact.intro"
                    as="p"
                    multiline
                    fallback="Have questions, suggestions, or feedback? We'd love to hear from you!"
                    className="mb-8 text-muted-foreground"
                  />
                  <p className="mb-8 text-sm text-muted-foreground">
                    This app is a student project built by two Olentangy Liberty High School students and backed by the Liberty Township trustees.
                  </p>
                  <Card className="text-left">
                    <CardContent className="p-6">
                      <div className="space-y-4">
                        <div>
                          <h3 className="font-semibold text-foreground mb-1">Township Administration</h3>
                          <a
                            href={`mailto:${TOWNSHIP_ADMINISTRATION_EMAIL}`}
                            className="text-primary hover:underline"
                          >
                            {TOWNSHIP_ADMINISTRATION_EMAIL}
                          </a>
                        </div>
                        <div>
                          <h3 className="font-semibold text-foreground mb-1">Office Hours</h3>
                          <EditableText
                            id="about.contact.office-hours"
                            as="p"
                            multiline
                            fallback="Monday - Friday: 8:00 AM - 5:00 PM"
                            className="text-muted-foreground"
                          />
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </section>
            ),
          },
          {
            id: 'site-builders',
            label: 'Site building',
            element: (
            <section className="pb-16 md:pb-24">
              <div className="container">
                <div className="mx-auto max-w-2xl text-center">
                  <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl">
                    Questions about how the site was built
                  </h2>
                  <p className="mb-8 text-muted-foreground">
                    This is for site-building questions only.
                  </p>
                  <Card className="text-left">
                    <CardContent className="p-6">
                      <div className="space-y-4">
                        {SITE_BUILDER_CONTACTS.map((person) => (
                          <div key={person.email}>
                            <h3 className="font-semibold text-foreground mb-1">{person.name}</h3>
                            <a
                              href={`mailto:${person.email}`}
                              className="text-primary hover:underline"
                            >
                              {person.email}
                            </a>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </section>
            ),
          },
        ]}
      />
    </Layout>
  );
}
//this is to test github desktop