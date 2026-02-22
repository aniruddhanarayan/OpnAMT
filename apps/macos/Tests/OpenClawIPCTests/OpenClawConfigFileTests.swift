import Foundation
import Testing
@testable import Opnamt

@Suite(.serialized)
struct OpnamtConfigFileTests {
    @Test
    func configPathRespectsEnvOverride() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("opnamt-config-\(UUID().uuidString)")
            .appendingPathComponent("opnamt.json")
            .path

        await TestIsolation.withEnvValues(["OPNAMT_CONFIG_PATH": override]) {
            #expect(OpnamtConfigFile.url().path == override)
        }
    }

    @MainActor
    @Test
    func remoteGatewayPortParsesAndMatchesHost() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("opnamt-config-\(UUID().uuidString)")
            .appendingPathComponent("opnamt.json")
            .path

        await TestIsolation.withEnvValues(["OPNAMT_CONFIG_PATH": override]) {
            OpnamtConfigFile.saveDict([
                "gateway": [
                    "remote": [
                        "url": "ws://gateway.ts.net:19999",
                    ],
                ],
            ])
            #expect(OpnamtConfigFile.remoteGatewayPort() == 19999)
            #expect(OpnamtConfigFile.remoteGatewayPort(matchingHost: "gateway.ts.net") == 19999)
            #expect(OpnamtConfigFile.remoteGatewayPort(matchingHost: "gateway") == 19999)
            #expect(OpnamtConfigFile.remoteGatewayPort(matchingHost: "other.ts.net") == nil)
        }
    }

    @MainActor
    @Test
    func setRemoteGatewayUrlPreservesScheme() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("opnamt-config-\(UUID().uuidString)")
            .appendingPathComponent("opnamt.json")
            .path

        await TestIsolation.withEnvValues(["OPNAMT_CONFIG_PATH": override]) {
            OpnamtConfigFile.saveDict([
                "gateway": [
                    "remote": [
                        "url": "wss://old-host:111",
                    ],
                ],
            ])
            OpnamtConfigFile.setRemoteGatewayUrl(host: "new-host", port: 2222)
            let root = OpnamtConfigFile.loadDict()
            let url = ((root["gateway"] as? [String: Any])?["remote"] as? [String: Any])?["url"] as? String
            #expect(url == "wss://new-host:2222")
        }
    }

    @Test
    func stateDirOverrideSetsConfigPath() async {
        let dir = FileManager().temporaryDirectory
            .appendingPathComponent("opnamt-state-\(UUID().uuidString)", isDirectory: true)
            .path

        await TestIsolation.withEnvValues([
            "OPNAMT_CONFIG_PATH": nil,
            "OPNAMT_STATE_DIR": dir,
        ]) {
            #expect(OpnamtConfigFile.stateDirURL().path == dir)
            #expect(OpnamtConfigFile.url().path == "\(dir)/opnamt.json")
        }
    }
}
