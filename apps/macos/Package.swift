// swift-tools-version: 6.2
// Package manifest for the Opnamt macOS companion (menu bar app + IPC library).

import PackageDescription

let package = Package(
    name: "Opnamt",
    platforms: [
        .macOS(.v15),
    ],
    products: [
        .library(name: "OpnamtIPC", targets: ["OpnamtIPC"]),
        .library(name: "OpnamtDiscovery", targets: ["OpnamtDiscovery"]),
        .executable(name: "Opnamt", targets: ["Opnamt"]),
        .executable(name: "opnamt-mac", targets: ["OpnamtMacCLI"]),
    ],
    dependencies: [
        .package(url: "https://github.com/orchetect/MenuBarExtraAccess", exact: "1.2.2"),
        .package(url: "https://github.com/swiftlang/swift-subprocess.git", from: "0.1.0"),
        .package(url: "https://github.com/apple/swift-log.git", from: "1.8.0"),
        .package(url: "https://github.com/sparkle-project/Sparkle", from: "2.8.1"),
        .package(url: "https://github.com/steipete/Peekaboo.git", branch: "main"),
        .package(path: "../shared/OpnamtKit"),
        .package(path: "../../Swabble"),
    ],
    targets: [
        .target(
            name: "OpnamtIPC",
            dependencies: [],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "OpnamtDiscovery",
            dependencies: [
                .product(name: "OpnamtKit", package: "OpnamtKit"),
            ],
            path: "Sources/OpnamtDiscovery",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .executableTarget(
            name: "Opnamt",
            dependencies: [
                "OpnamtIPC",
                "OpnamtDiscovery",
                .product(name: "OpnamtKit", package: "OpnamtKit"),
                .product(name: "OpnamtChatUI", package: "OpnamtKit"),
                .product(name: "OpnamtProtocol", package: "OpnamtKit"),
                .product(name: "SwabbleKit", package: "swabble"),
                .product(name: "MenuBarExtraAccess", package: "MenuBarExtraAccess"),
                .product(name: "Subprocess", package: "swift-subprocess"),
                .product(name: "Logging", package: "swift-log"),
                .product(name: "Sparkle", package: "Sparkle"),
                .product(name: "PeekabooBridge", package: "Peekaboo"),
                .product(name: "PeekabooAutomationKit", package: "Peekaboo"),
            ],
            exclude: [
                "Resources/Info.plist",
            ],
            resources: [
                .copy("Resources/Opnamt.icns"),
                .copy("Resources/DeviceModels"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .executableTarget(
            name: "OpnamtMacCLI",
            dependencies: [
                "OpnamtDiscovery",
                .product(name: "OpnamtKit", package: "OpnamtKit"),
                .product(name: "OpnamtProtocol", package: "OpnamtKit"),
            ],
            path: "Sources/OpnamtMacCLI",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .testTarget(
            name: "OpnamtIPCTests",
            dependencies: [
                "OpnamtIPC",
                "Opnamt",
                "OpnamtDiscovery",
                .product(name: "OpnamtProtocol", package: "OpnamtKit"),
                .product(name: "SwabbleKit", package: "swabble"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
                .enableExperimentalFeature("SwiftTesting"),
            ]),
    ])
