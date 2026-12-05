import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PARK_SELECTOR_ENABLED } from '@/config/features';
import { EditableText } from '@/components/editor/EditableText';

const CallToAction = () => {
  return (
    <section className="py-20 bg-primary/5">
      <div className="container">
        <div className="mx-auto max-w-2xl text-center">
          <EditableText id="home.cta.title" as="h2" fallback="Ready to Explore?" className="mb-4 block text-3xl font-bold text-foreground md:text-4xl" />
          <EditableText
            id="home.cta.intro"
            as="p"
            multiline
            fallback="Start discovering the beautiful parks in your community today."
            className="mb-8 text-lg text-muted-foreground"
          />
          <div className="flex flex-col gap-4 sm:flex-row sm:justify-center">
            <Button asChild size="lg" className="gap-2">
              <Link to="/map">
                <EditableText id="home.cta.map-button" fallback="Open Interactive Map" />
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            {PARK_SELECTOR_ENABLED ? (
              <Button asChild size="lg" variant="outline">
                <Link to="/ai-helper"><EditableText id="home.cta.park-selector-button" fallback="Get Park Recommendations" /></Link>
              </Button>
            ) : (
              <Button asChild size="lg" variant="outline">
                <Link to="/parks"><EditableText id="home.cta.parks-button" fallback="Explore Our Parks" /></Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default CallToAction;
