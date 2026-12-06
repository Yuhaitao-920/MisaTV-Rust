use crate::models::LiveChannel;

/// 解析直播订阅：M3U（#EXTINF / #EXTGRP）与 TXT（名称,URL）。
pub fn parse_subscription(text: &str) -> Vec<LiveChannel> {
    let mut channels = Vec::new();
    let mut pending_name: Option<String> = None;
    let mut pending_group: Option<String> = None;

    for raw in text.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with("#EXTM3U") {
            continue;
        }
        if let Some(name) = line.strip_prefix("#EXTINF:") {
            pending_name = name.split(',').nth(1).map(|s| s.trim().to_string());
            continue;
        }
        if let Some(group) = line.strip_prefix("#EXTGRP:") {
            pending_group = Some(group.trim().to_string());
            continue;
        }
        if line.starts_with('#') {
            continue;
        }

        let (name, url) = if let Some(pending) = pending_name.take() {
            (pending, line.to_string())
        } else if let Some((name, url)) = line.split_once(',') {
            (name.trim().to_string(), url.trim().to_string())
        } else {
            continue;
        };
        if url.is_empty() {
            continue;
        }
        channels.push(LiveChannel {
            name,
            url,
            group: pending_group.take(),
        });
    }
    channels
}
