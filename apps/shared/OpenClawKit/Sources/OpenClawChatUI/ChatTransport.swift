import Foundation

public enum OpnamtChatTransportEvent: Sendable {
    case health(ok: Bool)
    case tick
    case chat(OpnamtChatEventPayload)
    case agent(OpnamtAgentEventPayload)
    case seqGap
}

public protocol OpnamtChatTransport: Sendable {
    func requestHistory(sessionKey: String) async throws -> OpnamtChatHistoryPayload
    func sendMessage(
        sessionKey: String,
        message: String,
        thinking: String,
        idempotencyKey: String,
        attachments: [OpnamtChatAttachmentPayload]) async throws -> OpnamtChatSendResponse

    func abortRun(sessionKey: String, runId: String) async throws
    func listSessions(limit: Int?) async throws -> OpnamtChatSessionsListResponse

    func requestHealth(timeoutMs: Int) async throws -> Bool
    func events() -> AsyncStream<OpnamtChatTransportEvent>

    func setActiveSessionKey(_ sessionKey: String) async throws
}

extension OpnamtChatTransport {
    public func setActiveSessionKey(_: String) async throws {}

    public func abortRun(sessionKey _: String, runId _: String) async throws {
        throw NSError(
            domain: "OpnamtChatTransport",
            code: 0,
            userInfo: [NSLocalizedDescriptionKey: "chat.abort not supported by this transport"])
    }

    public func listSessions(limit _: Int?) async throws -> OpnamtChatSessionsListResponse {
        throw NSError(
            domain: "OpnamtChatTransport",
            code: 0,
            userInfo: [NSLocalizedDescriptionKey: "sessions.list not supported by this transport"])
    }
}
