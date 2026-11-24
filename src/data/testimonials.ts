export interface Testimonial {
  quote: string;
  name: string;
  role: string;
  company: string;
}

// Add only quotes the person has approved in writing. The section renders nothing while this is empty.
export const testimonials: Testimonial[] = [];
