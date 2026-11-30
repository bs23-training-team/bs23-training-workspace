import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type VideoPick = {
  videoId: string;
  videoUrl: string;
  title: string;
  channel: string;
  views: number;
  likes: number;
};

@Injectable()
export class YoutubeService {
  private readonly key: string;
  private readonly base = 'https://www.googleapis.com/youtube/v3';

  
  private readonly cache = new Map<string, { data: VideoPick; exp: number }>();
  private readonly ttl = 6 * 60 * 60 * 1000;

  constructor(private readonly config: ConfigService) {
    this.key = this.config.getOrThrow<string>('YOUTUBE_API_KEY');
  }

  private urlOf(id: string) {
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

  private toPick(v: any): VideoPick {
    return {
      videoId: v.id as string,
      videoUrl: this.urlOf(v.id),
      title: v.snippet?.title ?? '',
      channel: v.snippet?.channelTitle ?? '',
      views: Number(v.statistics?.viewCount ?? 0),
      likes: Number(v.statistics?.likeCount ?? 0),
    };
  }

  // search best youtube videos
  async findBestVideos(query: string, take = 4): Promise<VideoPick[]> {
    try {
      // 1) search (100 unit)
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
      const sRes = await fetch(sUrl);
      if (!sRes.ok) throw new Error(`search ${sRes.status}`);
      const sData: any = await sRes.json();
      const ids: string[] = (sData.items ?? [])
        .map((i: any) => i.id?.videoId)
        .filter(Boolean);
      if (!ids.length) return [];

      // 2) stats (1 unit)
      const vUrl = new URL(`${this.base}/videos`);
      vUrl.search = new URLSearchParams({
        key: this.key,
        part: 'statistics,snippet',
        id: ids.join(','),
      }).toString();
      const vRes = await fetch(vUrl);
      if (!vRes.ok) throw new Error(`videos ${vRes.status}`);
      const vData: any = await vRes.json();

      // 3) score + sort
      const scored = (vData.items ?? [])
        .map((v: any) => {
          const pick = this.toPick(v);
          const ratio = pick.views >= 100 ? pick.likes / pick.views : 0;
          return {
            ...pick,
            score: Math.log10(pick.views + 1) * 0.6 + ratio * 100 * 0.4,
          };
        })
        .filter((v: any) => v.views >= 100)
        .sort((a: any, b: any) => b.score - a.score);

      
      const seen = new Set<string>();
      const picks: VideoPick[] = [];
      for (const v of scored) {
        if (seen.has(v.channel)) continue;
        seen.add(v.channel);
        const { score, ...rest } = v;
        picks.push(rest);
        this.cache.set(rest.videoId, { data: rest, exp: Date.now() + this.ttl });
        if (picks.length === take) break;
      }
      return picks;
    } catch (e: any) {
      console.warn(`YouTube failed for "${query}": ${e?.message}`);
      return [];
    }
  }

  // ---------- DB র URL থেকে পুরো তথ্য ফেরত আনা (API response এর সময়) ----------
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
        const res = await fetch(vUrl);
        if (!res.ok) throw new Error(`videos ${res.status}`);
        const data: any = await res.json();
        for (const v of data.items ?? []) {
          this.cache.set(v.id, { data: this.toPick(v), exp: now + this.ttl });
        }
      } catch (e: any) {
        console.warn(`YouTube stats failed: ${e?.message}`);
      }
    }

    // YouTube fail করলেও অন্তত url ফেরত যাবে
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