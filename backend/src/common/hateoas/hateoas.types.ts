export type HateoasHttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface HateoasLink {
  href: string;
  method: HateoasHttpMethod;
  title?: string;
  templated?: boolean;
}

export type HateoasLinks = Record<string, HateoasLink>;

export interface HateoasEnrichmentResult<T = unknown> {
  body: T;
  headerLinks?: HateoasLinks;
}
