// swift-tools-version: 6.2

import PackageDescription

let package = Package(
    name: "OpnamtKit",
    platforms: [
        .iOS(.v18),
        .macOS(.v15),
    ],
    products: [
        .library(name: "OpnamtProtocol", targets: ["OpnamtProtocol"]),
        .library(name: "OpnamtKit", targets: ["OpnamtKit"]),
        .library(name: "OpnamtChatUI", targets: ["OpnamtChatUI"]),
    ],
    dependencies: [
        .package(url: "https://github.com/steipete/ElevenLabsKit", exact: "0.1.0"),
        .package(url: "https://github.com/gonzalezreal/textual", exact: "0.3.1"),
    ],
    targets: [
        .target(
            name: "OpnamtProtocol",
            path: "Sources/OpnamtProtocol",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "OpnamtKit",
            dependencies: [
                "OpnamtProtocol",
                .product(name: "ElevenLabsKit", package: "ElevenLabsKit"),
            ],
            path: "Sources/OpnamtKit",
            resources: [
                .process("Resources"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "OpnamtChatUI",
            dependencies: [
                "OpnamtKit",
                .product(
                    name: "Textual",
                    package: "textual",
                    condition: .when(platforms: [.macOS, .iOS])),
            ],
            path: "Sources/OpnamtChatUI",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .testTarget(
            name: "OpnamtKitTests",
            dependencies: ["OpnamtKit", "OpnamtChatUI"],
            path: "Tests/OpnamtKitTests",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
                .enableExperimentalFeature("SwiftTesting"),
            ]),
    ])
