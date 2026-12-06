"use client";

import { PlayCircle } from "lucide-react";
import { formatViews, thumbnailFor } from "../videos";
import type { Video } from "../types";

/** A YouTube card. Clicking opens the video in a new tab. */
export function VideoCard({ video }: { video: Video }) {
  return (
    <a
      href={video.videoUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="group overflow-hidden rounded-xl border border-line bg-white transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
    >
      <div className="relative aspect-video bg-slate-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumbnailFor(video.videoId)}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          width={480}
          height={360}
        />
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <PlayCircle className="h-10 w-10 text-white drop-shadow" />
        </span>
      </div>
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-medium text-ink group-hover:text-brand-700">{video.title}</p>
        {video.channel && <p className="mt-1 text-xs text-muted">{video.channel}</p>}
        {video.views > 0 && <p className="mt-0.5 text-xs text-muted">{formatViews(video.views)}</p>}
      </div>
    </a>
  );
}
