// A single PNG travels over stdin. Return line boxes in top-left coordinates.
import Foundation
import Vision

struct OCRLine: Encodable {
    let text: String
    let score: Float
    let box: [Double]
}

do {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["en-US"]
    request.usesLanguageCorrection = false
    let handler = VNImageRequestHandler(data: data, options: [:])
    try handler.perform([request])
    let rows: [OCRLine] = (request.results ?? []).compactMap { observation in
        guard let best = observation.topCandidates(1).first else { return nil }
        let r = observation.boundingBox
        return OCRLine(text: best.string, score: best.confidence,
                       box: [r.minX, 1 - r.maxY, r.maxX, 1 - r.minY])
    }
    FileHandle.standardOutput.write(try JSONEncoder().encode(rows))
} catch {
    FileHandle.standardError.write(Data("Vision could not read this image.\n".utf8))
    exit(1)
}
