import { Link } from 'react-router';
import { ArrowRight, TreePine, Users, Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CALENDAR_ENABLED, PARK_SELECTOR_ENABLED } from '@/config/features';
import heroPark from "@/assets/hero-park.jpg";
import { EditableText } from '@/components/editor/EditableText';
import { EditableImage } from '@/components/editor/EditableImage';

const stats = [
  { icon: TreePine, value: '8', label: 'Parks' },
  { icon: Users, value: '35K+', label: 'Residents' },
  { icon: Heart, value: '100+', label: 'Events/Year' },
];

const Hero = () => {
  return (
    <section className="relative overflow-hidden min-h-screen flex items-center">
      {/* Background Image */}
      <div className="absolute inset-0">
        <EditableImage
          id="home.hero.image"
          fallbackSrc={heroPark}
          alt="Aerial view of Liberty Township parks"
          className="w-full h-full object-cover"
          buttonClassName="bottom-6 right-6"
        />
        <div className="absolute inset-0 bg-linear-to-b from-foreground/40 via-foreground/50 to-foreground/70" />
      </div>

      <div className="container relative py-20 md:py-32">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 backdrop-blur-xs px-4 py-1.5 text-sm text-primary-foreground">
            <TreePine className="h-4 w-4" />
            <EditableText id="home.hero.badge" fallback="Liberty Township, in Powell, Ohio" />
          </div>

          <h1 className="mb-6 text-4xl font-bold tracking-tight text-primary-foreground md:text-5xl lg:text-6xl">
            <EditableText id="home.hero.title" fallback="Discover and Enjoy" />{' '}
            <EditableText id="home.hero.title-highlight" fallback="Liberty Township's Parks" className="text-accent-foreground" />
          </h1>

          <EditableText
            id="home.hero.intro"
            as="p"
            multiline
            className="mb-8 block text-lg text-primary-foreground/90 md:text-xl"
            fallback={`Plan your visit, explore our parks, report issues, vote on improvements${PARK_SELECTOR_ENABLED ? ', and get AI-powered park recommendations' : ''}. Your complete guide to the best outdoor experiences in our community.`}
          />

          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Button asChild size="lg" className="gap-2">
              <Link to="/voting">
                <EditableText id="home.hero.primary-button" fallback="Have Your Say" />
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <Link to={CALENDAR_ENABLED ? '/calendar' : '/announcements'}>
                {CALENDAR_ENABLED ? (
                  <EditableText id="home.hero.events-button" fallback="View Events" />
                ) : (
                  <EditableText id="home.hero.announcements-button" fallback="View Announcements" />
                )}
              </Link>
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="mt-16 grid grid-cols-3 gap-4 md:gap-8">
          {stats.map((stat, i) => (
            <div key={stat.label} className="text-center">
              <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary-foreground/20 backdrop-blur-xs">
                <stat.icon className="h-6 w-6 text-primary-foreground" />
              </div>
              <EditableText id={`home.hero.stat-${i + 1}.value`} fallback={stat.value} as="div" className="text-2xl font-bold text-primary-foreground md:text-3xl" />
              <EditableText id={`home.hero.stat-${i + 1}.label`} fallback={stat.label} as="div" className="text-sm text-primary-foreground/80" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Hero;
