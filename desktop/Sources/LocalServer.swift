import Foundation
import Network

/// A small HTTP/1.1 server that serves the bundled web app on loopback.
///
/// The app is served over http rather than file:// on purpose: the pv bridge
/// answers CORS for the calling origin, and a real http origin is what a
/// browser client would send.
final class LocalServer {
    private let root: URL
    private let queue = DispatchQueue(label: "qstudio.http", attributes: .concurrent)
    private var listener: NWListener?
    private(set) var port: UInt16 = 0

    init(root: URL) {
        self.root = root.standardizedFileURL
    }

    func start() throws {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredLocalEndpoint = NWEndpoint.hostPort(host: "127.0.0.1", port: .any)
        let listener = try NWListener(using: params)
        self.listener = listener

        let ready = DispatchSemaphore(value: 0)
        listener.stateUpdateHandler = { state in
            if case .ready = state { ready.signal() }
            if case .failed = state { ready.signal() }
        }
        listener.newConnectionHandler = { [weak self] connection in
            self?.accept(connection)
        }
        listener.start(queue: queue)
        _ = ready.wait(timeout: .now() + 5)
        if let p = listener.port?.rawValue {
            port = p
        } else {
            throw NSError(domain: "qstudio", code: 1,
                          userInfo: [NSLocalizedDescriptionKey: "server did not start"])
        }
    }

    private func accept(_ connection: NWConnection) {
        connection.start(queue: queue)
        receive(connection, buffer: Data())
    }

    private func receive(_ connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 64 * 1024) { [weak self] chunk, _, done, error in
            guard let self else { return }
            var data = buffer
            if let chunk { data.append(chunk) }
            if error != nil {
                connection.cancel()
                return
            }
            if let headerEnd = data.range(of: Data("\r\n\r\n".utf8)) {
                let head = String(decoding: data[..<headerEnd.lowerBound], as: UTF8.self)
                self.respond(connection, head: head)
                return
            }
            if done || data.count > 128 * 1024 {
                connection.cancel()
                return
            }
            self.receive(connection, buffer: data)
        }
    }

    private func respond(_ connection: NWConnection, head: String) {
        let lines = head.split(separator: "\r\n", omittingEmptySubsequences: false)
        let requestLine = lines.first.map(String.init) ?? ""
        let parts = requestLine.split(separator: " ")
        guard parts.count >= 2 else {
            send(connection, status: "400 Bad Request", type: "text/plain", body: Data("bad request".utf8))
            return
        }
        let method = String(parts[0])
        var path = String(parts[1])
        if let q = path.firstIndex(of: "?") { path = String(path[..<q]) }
        path = path.removingPercentEncoding ?? path

        if path == "/" || path.isEmpty { path = "/index.html" }
        let relative = path.hasPrefix("/") ? String(path.dropFirst()) : path

        guard !relative.contains(".."), let fileURL = resolve(relative) else {
            if method == "GET" || method == "HEAD" {
                // Unknown path with no extension is a client route: serve the shell.
                if (relative as NSString).pathExtension.isEmpty, let index = resolve("index.html") {
                    deliver(connection, method: method, url: index)
                    return
                }
            }
            send(connection, status: "404 Not Found", type: "text/plain", body: Data("not found".utf8))
            return
        }
        deliver(connection, method: method, url: fileURL)
    }

    private func resolve(_ relative: String) -> URL? {
        let candidate = root.appendingPathComponent(relative).standardizedFileURL
        guard candidate.path.hasPrefix(root.path) else { return nil }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: candidate.path, isDirectory: &isDir), !isDir.boolValue else {
            return nil
        }
        return candidate
    }

    private func deliver(_ connection: NWConnection, method: String, url: URL) {
        guard let body = try? Data(contentsOf: url) else {
            send(connection, status: "404 Not Found", type: "text/plain", body: Data("not found".utf8))
            return
        }
        let type = LocalServer.mimeType(for: url.pathExtension)
        if method == "HEAD" {
            let head = "HTTP/1.1 200 OK\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nConnection: close\r\n\r\n"
            connection.send(content: Data(head.utf8), completion: .contentProcessed { _ in connection.cancel() })
            return
        }
        send(connection, status: "200 OK", type: type, body: body)
    }

    private func send(_ connection: NWConnection, status: String, type: String, body: Data) {
        var response = Data()
        response.append(Data("HTTP/1.1 \(status)\r\n".utf8))
        response.append(Data("Content-Type: \(type)\r\n".utf8))
        response.append(Data("Content-Length: \(body.count)\r\n".utf8))
        response.append(Data("Cache-Control: no-cache\r\n".utf8))
        response.append(Data("Connection: close\r\n\r\n".utf8))
        response.append(body)
        connection.send(content: response, completion: .contentProcessed { _ in connection.cancel() })
    }

    private static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "map": return "application/json; charset=utf-8"
        case "wasm": return "application/wasm"
        case "q": return "text/plain; charset=utf-8"
        case "md": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
