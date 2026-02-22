import Foundation

public enum OpnamtCameraCommand: String, Codable, Sendable {
    case list = "camera.list"
    case snap = "camera.snap"
    case clip = "camera.clip"
}

public enum OpnamtCameraFacing: String, Codable, Sendable {
    case back
    case front
}

public enum OpnamtCameraImageFormat: String, Codable, Sendable {
    case jpg
    case jpeg
}

public enum OpnamtCameraVideoFormat: String, Codable, Sendable {
    case mp4
}

public struct OpnamtCameraSnapParams: Codable, Sendable, Equatable {
    public var facing: OpnamtCameraFacing?
    public var maxWidth: Int?
    public var quality: Double?
    public var format: OpnamtCameraImageFormat?
    public var deviceId: String?
    public var delayMs: Int?

    public init(
        facing: OpnamtCameraFacing? = nil,
        maxWidth: Int? = nil,
        quality: Double? = nil,
        format: OpnamtCameraImageFormat? = nil,
        deviceId: String? = nil,
        delayMs: Int? = nil)
    {
        self.facing = facing
        self.maxWidth = maxWidth
        self.quality = quality
        self.format = format
        self.deviceId = deviceId
        self.delayMs = delayMs
    }
}

public struct OpnamtCameraClipParams: Codable, Sendable, Equatable {
    public var facing: OpnamtCameraFacing?
    public var durationMs: Int?
    public var includeAudio: Bool?
    public var format: OpnamtCameraVideoFormat?
    public var deviceId: String?

    public init(
        facing: OpnamtCameraFacing? = nil,
        durationMs: Int? = nil,
        includeAudio: Bool? = nil,
        format: OpnamtCameraVideoFormat? = nil,
        deviceId: String? = nil)
    {
        self.facing = facing
        self.durationMs = durationMs
        self.includeAudio = includeAudio
        self.format = format
        self.deviceId = deviceId
    }
}
