import DeviceCheck
import ExpoModulesCore

public class ShotdayDeviceCheckModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ShotdayDeviceCheck")

    AsyncFunction("generateToken") { (promise: Promise) in
      guard DCDevice.current.isSupported else {
        promise.reject("UNSUPPORTED", "DeviceCheck is not supported on this device")
        return
      }

      DCDevice.current.generateToken { data, error in
        if let error {
          promise.reject("TOKEN_FAILED", error.localizedDescription)
          return
        }
        guard let data else {
          promise.reject("TOKEN_EMPTY", "No DeviceCheck token returned")
          return
        }
        promise.resolve(data.base64EncodedString())
      }
    }
  }
}
