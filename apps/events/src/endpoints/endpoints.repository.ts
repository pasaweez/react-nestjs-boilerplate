export interface Endpoint {
  id: string;
  ownerId: string;
  url: string;
  eventTypes: string[];
  active: boolean;
  disabledAt: Date | null;
  createdAt: Date;
}

export interface NewEndpoint {
  ownerId: string;
  url: string;
  eventTypes: string[];
  secrets: string[];
}

/** Every read and delete is scoped by owner. Secrets are never read back here. */
export interface EndpointsRepository {
  create(data: NewEndpoint): Promise<Endpoint>;
  count(ownerId: string): Promise<number>;
  list(ownerId: string): Promise<Endpoint[]>;
  find(ownerId: string, id: string): Promise<Endpoint | null>;
  /** False when the owner has no such endpoint. */
  delete(ownerId: string, id: string): Promise<boolean>;
}

export const ENDPOINTS_REPOSITORY = Symbol('ENDPOINTS_REPOSITORY');
