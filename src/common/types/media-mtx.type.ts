export interface MediaMtxSource {
  type: string;
  id: string;
}

export interface MediaMtxPathResponse {
  source: MediaMtxSource | null;
}

export interface MediaMtxPathsListResponse {
  items: { name: string; ready: boolean }[];
}
