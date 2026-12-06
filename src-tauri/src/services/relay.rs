use reqwest::blocking::Client;
use std::time::Duration;
use tiny_http::{Header, Response, Server, StatusCode};

/// 本机中继：127.0.0.1:9978/?url=<encoded>&ua=&referer=&cookie=
/// 用途与上游一致：给取流请求注入 UA / Referer / Cookie。
pub fn start() {
    std::thread::spawn(|| {
        let server = match Server::http("127.0.0.1:9978") {
            Ok(s) => s,
            Err(e) => {
                eprintln!("[relay] 无法监听 127.0.0.1:9978: {e}");
                return;
            }
        };
        let client = match Client::builder()
            .timeout(Duration::from_secs(30))
            .danger_accept_invalid_certs(true)
            .build()
        {
            Ok(c) => c,
            Err(e) => {
                eprintln!("[relay] 创建 HTTP 客户端失败: {e}");
                return;
            }
        };

        for request in server.incoming_requests() {
            let uri = match reqwest::Url::parse(&format!("http://relay.local{}", request.url())) {
                Ok(u) => u,
                Err(_) => {
                    let _ = request.respond(Response::from_string("bad request").with_status_code(StatusCode(400)));
                    continue;
                }
            };
            let mut pairs = uri.query_pairs();
            let target = pairs
                .find(|(k, _)| k == "url")
                .map(|(_, v)| v.into_owned());
            let ua = pairs.find(|(k, _)| k == "ua").map(|(_, v)| v.into_owned());
            let referer = pairs.find(|(k, _)| k == "referer").map(|(_, v)| v.into_owned());
            let cookie = pairs.find(|(k, _)| k == "cookie").map(|(_, v)| v.into_owned());

            let Some(target) = target else {
                let _ = request.respond(Response::from_string("missing url").with_status_code(StatusCode(400)));
                continue;
            };

            let mut builder = client.get(&target);
            if let Some(ua) = ua {
                builder = builder.header("User-Agent", ua);
            } else {
                builder = builder.header("User-Agent", "Mozilla/5.0 (Linux; Android 13)");
            }
            if let Some(referer) = referer {
                builder = builder.header("Referer", referer);
            }
            if let Some(cookie) = cookie {
                builder = builder.header("Cookie", cookie);
            }

            let response = match builder.send() {
                Ok(r) => r,
                Err(e) => {
                    let _ = request.respond(
                        Response::from_string(format!("upstream error: {e}"))
                            .with_status_code(StatusCode(502)),
                    );
                    continue;
                }
            };

            let status = response.status().as_u16();
            let content_type = response
                .headers()
                .get(reqwest::header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("application/octet-stream")
                .to_string();
            let body = response.bytes().unwrap_or_default().to_vec();

            let mut out = Response::from_data(body).with_status_code(StatusCode(status));
            if let Ok(header) = Header::from_bytes(&b"Content-Type"[..], content_type.as_bytes()) {
                out.add_header(header);
            }
            if let Ok(header) = Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]) {
                out.add_header(header);
            }
            let _ = request.respond(out);
        }
    });
}
