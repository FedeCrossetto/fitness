import ExpoModulesCore
import MapKit

/// Lugares de Apple Maps.
public class ResetPlacesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ResetPlaces")

    AsyncFunction("nearbyGyms") { (latitude: Double, longitude: Double, radius: Double) async throws -> [[String: Any]] in
      let center = CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
      let request = MKLocalPointsOfInterestRequest(center: center, radius: radius)
      request.pointOfInterestFilter = MKPointOfInterestFilter(including: [.fitnessCenter])
      return try await run(MKLocalSearch(request: request))
    }

    AsyncFunction("search") { (text: String, latitude: Double, longitude: Double) async throws -> [[String: Any]] in
      let request = MKLocalSearch.Request()
      request.naturalLanguageQuery = text
      request.region = MKCoordinateRegion(
        center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude),
        latitudinalMeters: 50_000,
        longitudinalMeters: 50_000
      )
      return try await run(MKLocalSearch(request: request))
    }
  }
}

private func run(_ search: MKLocalSearch) async throws -> [[String: Any]] {
  do {
    return try await search.start().mapItems.compactMap { item -> [String: Any]? in
      guard let name = item.name else { return nil }
      let coordinate = item.placemark.coordinate
      return [
        "name": name,
        "city": item.placemark.locality ?? "",
        "region": item.placemark.administrativeArea ?? "",
        "latitude": coordinate.latitude,
        "longitude": coordinate.longitude
      ]
    }
  } catch let error as MKError where error.code == .placemarkNotFound {
    // Así avisa Apple que no encontró nada.
    return []
  }
}
