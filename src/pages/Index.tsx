import {Header} from "@/components/layout/Header";
import Hero from "@/components/layout/Hero";
import FeaturedParks from "@/components/layout/FeaturedParks";
import Events from "@/components/layout/Events";
import Amenities from "@/components/layout/Amenities";
import CallToAction from "@/components/layout/CallToAction";
import Parks from "@/components/layout/Parks";
import {Footer} from "@/components/layout/Footer";
import { EditableSections } from "@/components/editor/EditableSections";

const Index = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <EditableSections
          page="home"
          sections={[
            { id: "hero", label: "Hero", element: <Hero /> },
            { id: "parks", label: "Featured parks", element: <Parks /> },
            { id: "features", label: "Site features", element: <FeaturedParks /> },
            { id: "cta", label: "Call to action", element: <CallToAction /> },
          ]}
        />
      </main>
      <Footer />
    </div>
  );
};

export default Index;
