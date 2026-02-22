import OpnamtKit
import OpnamtProtocol
import Foundation

// Prefer the OpnamtKit wrapper to keep gateway request payloads consistent.
typealias AnyCodable = OpnamtKit.AnyCodable
typealias InstanceIdentity = OpnamtKit.InstanceIdentity

extension AnyCodable {
    var stringValue: String? { self.value as? String }
    var boolValue: Bool? { self.value as? Bool }
    var intValue: Int? { self.value as? Int }
    var doubleValue: Double? { self.value as? Double }
    var dictionaryValue: [String: AnyCodable]? { self.value as? [String: AnyCodable] }
    var arrayValue: [AnyCodable]? { self.value as? [AnyCodable] }

    var foundationValue: Any {
        switch self.value {
        case let dict as [String: AnyCodable]:
            dict.mapValues { $0.foundationValue }
        case let array as [AnyCodable]:
            array.map(\.foundationValue)
        default:
            self.value
        }
    }
}

extension OpnamtProtocol.AnyCodable {
    var stringValue: String? { self.value as? String }
    var boolValue: Bool? { self.value as? Bool }
    var intValue: Int? { self.value as? Int }
    var doubleValue: Double? { self.value as? Double }
    var dictionaryValue: [String: OpnamtProtocol.AnyCodable]? { self.value as? [String: OpnamtProtocol.AnyCodable] }
    var arrayValue: [OpnamtProtocol.AnyCodable]? { self.value as? [OpnamtProtocol.AnyCodable] }

    var foundationValue: Any {
        switch self.value {
        case let dict as [String: OpnamtProtocol.AnyCodable]:
            dict.mapValues { $0.foundationValue }
        case let array as [OpnamtProtocol.AnyCodable]:
            array.map(\.foundationValue)
        default:
            self.value
        }
    }
}
