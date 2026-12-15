import { Link } from 'react-router';
import { TreePine, Mail } from 'lucide-react';
import { TOWNSHIP_ADMINISTRATION_EMAIL } from '@/config/contacts';
import { CALENDAR_ENABLED, IN_APP_REPORTS, PARK_ISSUE_URL } from '@/config/features';
import { EditableText } from '@/components/editor/EditableText';
import { useSiteContent } from '@/contexts/useSiteContent';

export function Footer() {
  const currentYear = new Date().getFullYear();
  const { get } = useSiteContent();

  return (
    <footer className="border-t border-border bg-card">
      <div className="container py-12">
        <div className="grid gap-8 md:grid-cols-3">
          {/* Brand */}
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <TreePine className="h-5 w-5 text-primary-foreground" />
              </div>
              <span className="font-heading text-lg font-semibold text-foreground">
                Liberty Township Parks
              </span>
            </Link>
            <EditableText
              id="footer.tagline"
              as="p"
              multiline
              fallback="Discover, explore, and enjoy the beautiful parks of Liberty Township, in Powell, Ohio."
              className="text-sm text-muted-foreground max-w-xs"
            />
          </div>

          {/* Quick Links */}
          <div className="space-y-4">
            <EditableText id="footer.links-title" as="h3" fallback="Quick Links" className="block font-heading font-semibold text-foreground" />
            <nav className="flex flex-col gap-2">
              <Link to="/map" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                <EditableText id="footer.link.map" fallback="Interactive Map" />
              </Link>
              {CALENDAR_ENABLED ? (
                <Link to="/calendar" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <EditableText id="footer.link.calendar" fallback="Event Calendar" />
                </Link>
              ) : (
                <Link to="/announcements" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <EditableText id="footer.link.announcements" fallback="Announcements" />
                </Link>
              )}
              {IN_APP_REPORTS ? (
                <Link to="/report" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  <EditableText id="footer.link.report" fallback="Report an Issue" />
                </Link>
              ) : (
                <a
                  href={PARK_ISSUE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                >
                  <EditableText id="footer.link.report" fallback="Report an Issue" />
                </a>
              )}
              <Link to="/about" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                <EditableText id="footer.link.about" fallback="About Us" />
              </Link>
            </nav>
          </div>

          {/* Contact */}
          <div className="space-y-4">
            <EditableText id="footer.contact-title" as="h3" fallback="Contact" className="block font-heading font-semibold text-foreground" />
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Township Administration</p>
              <a
                href={`mailto:${get('footer.email', TOWNSHIP_ADMINISTRATION_EMAIL)}`}
                className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                <Mail className="h-4 w-4" />
                <EditableText id="footer.email" fallback={TOWNSHIP_ADMINISTRATION_EMAIL} />
              </a>
              <p className="text-sm text-muted-foreground">
                Liberty Parks is a student project built by two Olentangy Liberty High School students and backed by the Liberty Township trustees.
              </p>
            </div>
            <div className="flex gap-4 pt-2">
              <Link to="/privacy-policy" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                <EditableText id="footer.link.privacy" fallback="Privacy Policy" />
              </Link>
              <Link to="/terms-of-service" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                <EditableText id="footer.link.terms" fallback="Terms of Service" />
              </Link>
            </div>
          </div>
        </div>

        {/* Copyright */}
        <div className="mt-8 pt-8 border-t border-border space-y-2">
          {/* Not editable on purpose: this line must always be visible. */}
          <p className="text-center text-sm text-muted-foreground">
            A student-built site. The official Liberty Township website is{' '}
            <a
              href="https://www.libertytwp.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              libertytwp.org
            </a>
            .
          </p>
          <p className="text-center text-sm text-muted-foreground">
            <EditableText
              id="footer.copyright-line"
              fallback="© {year} Liberty Township Parks. All rights reserved."
              tokens={{ year: String(currentYear) }}
            />
          </p>
        </div>
      </div>
    </footer>
  );
}
