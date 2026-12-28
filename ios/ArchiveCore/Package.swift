// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "ArchiveCore",
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [.library(name: "ArchiveCore", targets: ["ArchiveCore"])],
    targets: [
        .target(name: "ArchiveCore"),
        .testTarget(name: "ArchiveCoreTests", dependencies: ["ArchiveCore"]),
    ]
)
