Pod::Spec.new do |s|
  s.name           = 'ShotdayDeviceCheck'
  s.version        = '1.0.0'
  s.summary        = 'Apple DeviceCheck token for Shotday Food Snap quota'
  s.description    = 'Local Expo module wrapping DCDevice.generateToken'
  s.author         = 'Shotday'
  s.homepage       = 'https://github.com/senthil930/shotday'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'DeviceCheck'

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
