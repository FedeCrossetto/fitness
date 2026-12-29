import ExpoModulesCore
import Foundation
import StoreKit

final class ProductUnavailableException: GenericException<String> {
  override var reason: String {
    "\(param) no está disponible en el App Store."
  }
}

/// Compra dentro de la app con StoreKit 2.
/// Acá no se decide quién tiene Pro: la app manda el id de cada transacción al servidor,
/// que se lo pregunta a Apple, y recién entonces la da por terminada.
public class ResetStoreModule: Module {
  private var listener: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("ResetStore")

    Events("onTransaction")

    // Renovaciones, compras que aprobó un familiar y las hechas desde otro dispositivo.
    OnStartObserving {
      self.listener = Task { [weak self] in
        for await result in StoreKit.Transaction.updates {
          if case .verified(let transaction) = result {
            self?.sendEvent("onTransaction", ["id": String(transaction.id)])
          }
        }
      }
    }

    OnStopObserving {
      self.listener?.cancel()
      self.listener = nil
    }

    AsyncFunction("getProducts") { (ids: [String]) async throws -> [[String: Any]] in
      let products = try await StoreKit.Product.products(for: ids)
      return products.map { product -> [String: Any] in
        let months = monthCount(of: product)
        return [
          "id": product.id,
          "amount": NSDecimalNumber(decimal: product.price).doubleValue,
          "price": product.displayPrice,
          "perMonth": (product.price / Decimal(months)).formatted(product.priceFormatStyle)
        ]
      }
    }

    /// `account` es la cuenta de Reset: queda guardada en la transacción.
    AsyncFunction("purchase") { (productId: String, account: String) async throws -> [String: Any] in
      guard
        let accountToken = UUID(uuidString: account),
        let product = try await StoreKit.Product.products(for: [productId]).first
      else {
        throw ProductUnavailableException(productId)
      }
      let result = try await product.purchase(options: [.appAccountToken(accountToken)])
      switch result {
      case .success(.verified(let transaction)):
        return ["status": "purchased", "id": String(transaction.id)]
      case .success(.unverified(_, let error)):
        throw error
      case .pending:
        return ["status": "pending"]
      default:
        return ["status": "cancelled"]
      }
    }

    /// Transacciones que todavía no se confirmaron con el servidor.
    AsyncFunction("getUnfinished") { () async throws -> [String] in
      var ids: [String] = []
      for await result in StoreKit.Transaction.unfinished {
        if case .verified(let transaction) = result {
          ids.append(String(transaction.id))
        }
      }
      return ids
    }

    /// Vuelve a pedirle al App Store las compras de la persona (puede pedirle que inicie sesión).
    AsyncFunction("restore") { () async throws -> [String] in
      try await StoreKit.AppStore.sync()
      var ids: [String] = []
      for await result in StoreKit.Transaction.currentEntitlements {
        if case .verified(let transaction) = result {
          ids.append(String(transaction.id))
        }
      }
      return ids
    }

    AsyncFunction("finish") { (id: String) async throws in
      for await result in StoreKit.Transaction.unfinished {
        if case .verified(let transaction) = result, String(transaction.id) == id {
          await transaction.finish()
        }
      }
    }
  }
}

private func monthCount(of product: StoreKit.Product) -> Int {
  guard let period = product.subscription?.subscriptionPeriod else { return 1 }
  switch period.unit {
  case .year: return period.value * 12
  case .month: return period.value
  default: return 1
  }
}
