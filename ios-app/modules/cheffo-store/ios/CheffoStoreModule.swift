import Foundation
import ExpoModulesCore
import StoreKit

// Adapted from Recipe Reborn's RecipeStoreModule. The server decides access;
// this module only shows Apple's plans, buys, and hands over signed receipts.
private let productIDs = ["com.cheffodoggo.app.premium.monthly", "com.cheffodoggo.app.premium.yearly"]
private enum StoreFailure: Error { case invalid, unavailable }

public class CheffoStoreModule: Module {
  private var listener: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("CheffoStore")
    Events("onTransaction")

    OnStartObserving {
      self.listener?.cancel()
      self.listener = Task { [weak self] in
        for await item in StoreKit.Transaction.updates {
          if Task.isCancelled { break }
          if case .verified(let tx) = item, productIDs.contains(tx.productID) {
            self?.sendEvent("onTransaction", ["signed": item.jwsRepresentation, "id": String(tx.id)])
          }
        }
      }
    }
    OnStopObserving { self.listener?.cancel() }
    OnDestroy { self.listener?.cancel() }

    AsyncFunction("plans") { () async throws -> [[String: String]] in
      var result: [[String: String]] = []
      for product in try await Product.products(for: productIDs).sorted(by: { $0.price < $1.price }) {
        guard let sub = product.subscription else { continue }
        var plan = [
          "id": product.id,
          "price": product.displayPrice,
          "period": sub.subscriptionPeriod.unit == .year ? "year" : "month",
        ]
        // Show an introductory offer only if one exists and this customer can have it.
        if let intro = sub.introductoryOffer, await sub.isEligibleForIntroOffer {
          plan["intro"] = describe(intro)
        }
        result.append(plan)
      }
      return result
    }

    AsyncFunction("buy") { (id: String, account: String) async throws -> [String: String] in
      guard productIDs.contains(id), let token = UUID(uuidString: account),
            let product = try await Product.products(for: [id]).first else { throw StoreFailure.unavailable }
      switch try await product.purchase(options: [.appAccountToken(token)]) {
      case .success(let item):
        guard case .verified(let tx) = item else { throw StoreFailure.invalid }
        return ["signed": item.jwsRepresentation, "id": String(tx.id)]
      case .pending: return ["state": "pending"]
      case .userCancelled: return ["state": "cancelled"]
      @unknown default: throw StoreFailure.unavailable
      }
    }

    AsyncFunction("transactions") { (restore: Bool) async throws -> [[String: String]] in
      if restore { try await AppStore.sync() }
      var result: [UInt64: [String: String]] = [:]
      func accept(_ item: VerificationResult<StoreKit.Transaction>) {
        if case .verified(let tx) = item, productIDs.contains(tx.productID) {
          result[tx.id] = ["signed": item.jwsRepresentation, "id": String(tx.id)]
        }
      }
      for await item in StoreKit.Transaction.unfinished { accept(item) }
      for await item in StoreKit.Transaction.currentEntitlements { accept(item) }
      return Array(result.values)
    }

    AsyncFunction("finish") { (id: String) async in
      for await item in StoreKit.Transaction.unfinished {
        if case .verified(let tx) = item, productIDs.contains(tx.productID), String(tx.id) == id {
          await tx.finish()
          break
        }
      }
    }
  }
}

private func describe(_ offer: Product.SubscriptionOffer) -> String {
  let count = offer.period.value * offer.periodCount
  let unit: String
  switch offer.period.unit {
  case .day: unit = "day"
  case .week: unit = "week"
  case .month: unit = "month"
  case .year: unit = "year"
  @unknown default: unit = "period"
  }
  let length = "\(count) \(unit)\(count == 1 ? "" : "s")"
  return offer.paymentMode == .freeTrial ? "Free for \(length)" : "\(offer.displayPrice) for \(length)"
}
