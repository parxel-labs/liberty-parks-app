import { useLocation } from "react-router";
import { useEffect } from "react";
import { EditableText } from '@/components/editor/EditableText';

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold"><EditableText id="not-found.code" fallback="404" /></h1>
        <p className="mb-4 text-xl text-muted-foreground"><EditableText id="not-found.title" fallback="Oops! Page not found" /></p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          <EditableText id="not-found.home-link" fallback="Return to Home" />
        </a>
      </div>
    </div>
  );
};

export default NotFound;
