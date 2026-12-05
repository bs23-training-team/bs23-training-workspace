import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** How long one YouTube Data API call may take before it is abandoned (the caller already handles a failed call). */
const FETCH_TIMEOUT_MS = 10_000;

export type VideoPick = {
  videoId: string;
  videoUrl: string;
  title: string;
  channel: string;
  views: number;
  likes: number;
};

/** The shape of the YouTube data API answers we read. */
type ApiVideo = {
  id?: string;
  snippet?: { title?: string; channelTitle?: string };
  statistics?: { viewCount?: string; likeCount?: string };
};

/** A search result: the video id is an object there, not a string. */
type ApiSearchItem = {
  id?: { videoId?: string };
};

type ApiSearchResponse = { items?: ApiSearchItem[] };
type ApiVideosResponse = { items?: ApiVideo[] };

@Injectable()
export class YoutubeService {
  private readonly logger = new Logger(YoutubeService.name);
  private readonly base = 'https://www.googleapis.com/youtube/v3';

  private readonly cache = new Map<string, { data: VideoPick; exp: number }>();
  private readonly ttl = 6 * 60 * 60 * 1000;

  constructor(private readonly config: ConfigService) {}

  /**
   * The key is read when it is first needed, so the API still starts without it.
   * A missing key means the videos are simply not available.
   */
  private get key(): string {
    const key = this.config.get<string>('YOUTUBE_API_KEY');
    if (!key) {
      throw new ServiceUnavailableException('YouTube is not configured.');
    }
    return key;
  }

  private urlOf(id: string): string {
    return `https://www.youtube.com/watch?v=${id}`;
  }

  private extractId(url: string): string | null {
    try {
      const u = new URL(url);
      if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null;
      return u.searchParams.get('v');
    } catch {
      return null;
    }
  }

  private toPick(v: ApiVideo): VideoPick {
    return {
      videoId: v.id as string,
      videoUrl: this.urlOf(v.id as string),
      title: v.snippet?.title ?? '',
      channel: v.snippet?.channelTitle ?? '',
      views: Number(v.statistics?.viewCount ?? 0),
      likes: Number(v.statistics?.likeCount ?? 0),
    };
  }

  /** Searches for the best YouTube videos for a query. Returns [] when YouTube is not available. */
  async findBestVideos(query: string, take = 4): Promise<VideoPick[]> {
    try {
      // 1) search (100 units)
      const sUrl = new URL(`${this.base}/search`);
      sUrl.search = new URLSearchParams({
        key: this.key,
        part: 'snippet',
        q: query,
        type: 'video',
        videoEmbeddable: 'true',
        relevanceLanguage: 'en',
        maxResults: '25',
      }).toString();
      const sRes = await fetch(sUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!sRes.ok) throw new Error(`search ${sRes.status}`);
      const sData = (await sRes.json()) as ApiSearchResponse;
      const ids: string[] = (sData.items ?? [])
        .map((i) => i.id?.videoId)
        .filter((id): id is string => !!id);
      if (!ids.length) return [];

      // 2) stats (1 unit)
      const vUrl = new URL(`${this.base}/videos`);
      vUrl.search = new URLSearchParams({
        key: this.key,
        part: 'statistics,snippet',
        id: ids.join(','),
      }).toString();
      const vRes = await fetch(vUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!vRes.ok) throw new Error(`videos ${vRes.status}`);
      const vData = (await vRes.json()) as ApiVideosResponse;

      // 3) score + sort
      const scored = (vData.items ?? [])
        .map((v) => {
          const pick = this.toPick(v);
          const ratio = pick.views >= 100 ? pick.likes / pick.views : 0;
          return {
            ...pick,
            score: Math.log10(pick.views + 1) * 0.6 + ratio * 100 * 0.4,
          };
        })
        .filter((v) => v.views >= 100)
        .sort((a, b) => b.score - a.score);

      const seen = new Set<string>();
      const picks: VideoPick[] = [];
      for (const v of scored) {
        if (seen.has(v.channel)) continue;
        seen.add(v.channel);
        const { score: _score, ...rest } = v;
        picks.push(rest);
        this.cache.set(rest.videoId, {
          data: rest,
          exp: Date.now() + this.ttl,
        });
        if (picks.length === take) break;
      }
      return picks;
    } catch (e: unknown) {
      this.logger.warn(`YouTube failed for "${query}": ${messageOf(e)}`);
      return [];
    }
  }

  /** Reads the full details of the stored video URLs, for the API response. */
  async getByUrls(urls: string[]): Promise<VideoPick[]> {
    const ids = urls
      .map((u) => this.extractId(u))
      .filter((x): x is string => !!x);
    if (!ids.length) return [];

    const now = Date.now();
    const missing = ids.filter((id) => (this.cache.get(id)?.exp ?? 0) < now);

    if (missing.length) {
      try {
        const vUrl = new URL(`${this.base}/videos`);
        vUrl.search = new URLSearchParams({
          key: this.key,
          part: 'statistics,snippet',
          id: missing.join(','),
        }).toString();
        const res = await fetch(vUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        if (!res.ok) throw new Error(`videos ${res.status}`);
        const data = (await res.json()) as ApiVideosResponse;
        for (const v of data.items ?? []) {
          if (!v.id) continue;
          this.cache.set(v.id, { data: this.toPick(v), exp: now + this.ttl });
        }
      } catch (e: unknown) {
        this.logger.warn(`YouTube stats failed: ${messageOf(e)}`);
      }
    }

    // When YouTube fails the URLs are still returned.
    return ids.map(
      (id) =>
        this.cache.get(id)?.data ?? {
          videoId: id,
          videoUrl: this.urlOf(id),
          title: '',
          channel: '',
          views: 0,
          likes: 0,
        },
    );
  }
}

/** The message of an unknown error, for the log line. */
function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
